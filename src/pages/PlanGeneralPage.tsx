import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { conCacheLocal, leerCacheLocal } from '../lib/consultaConCache'
import { useAuth } from '../lib/AuthContext'
import { puedeEscribir, usePerfil } from '../lib/usePerfil'
import { useFincas } from '../lib/useFincas'
import { useReferencias } from '../lib/useReferencias'
import { useProducciones } from '../lib/useProducciones'
import { flattenItems } from '../lib/aggregations'
import { getIsoWeek } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { posicionFinca } from '../lib/ordenFincas'
import { domToBlob } from 'modern-screenshot'
import { usePlanesDia } from '../lib/usePlanesDia'
import { compartirOdescargarArchivo } from '../lib/compartirArchivo'
import { leerLibroExcel } from '../lib/importarEscaleraExcel'
import { procesarLibroPlanDia, guardarImportacionPlanDia, type ResultadoImportacionPlanDia } from '../lib/importarPlanDiaExcel'
import TabButton from '../components/TabButton'
import SectionHeading from '../components/SectionHeading'
import type { PlanSemana } from '../types/plan'
import type { Referencia } from '../types/produccion'

const SEMANAS = Array.from({ length: 53 }, (_, i) => i + 1)

// Cajas equivalentes de 20kg de una meta en pallets, con el mismo criterio
// (cajas/pallet × factor de conversión de la referencia) que ya usa
// Registrar para la producción real.
function cajas20kgDe(pallets: number, cat: Referencia | null): number {
  if (!cat) return 0
  return Math.round(pallets * cat.cajas_pallet * cat.factor_conversion * 100) / 100
}

export default function PlanGeneralPage() {
  const { perfil: perfilVista } = usePerfil()
  const esAdmin = perfilVista?.rol === 'admin'
  const [vista, setVista] = useState<'semanal' | 'diario'>('semanal')

  if (perfilVista?.rol === 'operador') {
    return <Navigate to="/" replace />
  }

  // "Plan Diario" es admin-only de verdad (la RLS de planes_dia/plan_dia_items
  // solo deja pasar a es_admin, a diferencia del plan semanal que
  // admin_lectura sí puede ver en sus fincas) — ni la pestaña ni su
  // contenido se muestran para admin_lectura.
  const vistaEfectiva = esAdmin ? vista : 'semanal'

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Plan general</h1>

      <div className="mb-6 flex gap-1 border-b border-gray-200">
        <TabButton active={vistaEfectiva === 'semanal'} onClick={() => setVista('semanal')}>
          Plan semanal
        </TabButton>
        {esAdmin && (
          <TabButton active={vistaEfectiva === 'diario'} onClick={() => setVista('diario')}>
            Plan Diario
          </TabButton>
        )}
      </div>

      {vistaEfectiva === 'semanal' ? <PlanSemanalTab /> : <PlanDiarioTab />}
    </div>
  )
}

function PlanSemanalTab() {
  const { perfil, fincas: fincasAsignadas } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const esAdminLectura = perfil?.rol === 'admin_lectura'
  const { session } = useAuth()
  const { fincas: todasLasFincas } = useFincas()
  // El admin_lectura solo ve las fincas que se le asignaron, nunca el
  // catálogo completo (a diferencia del admin, que ve todas).
  const fincasSinOrdenar = esAdminLectura
    ? todasLasFincas.filter((f) => fincasAsignadas.includes(f.nombre))
    : todasLasFincas
  const fincas = useMemo(
    () => [...fincasSinOrdenar].sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincasSinOrdenar],
  )
  const { referencias } = useReferencias()

  const [semana, setSemana] = useState(() => getIsoWeek(fechaLocalHoy()))
  const [anio, setAnio] = useState(() => new Date().getFullYear())
  // _v2 porque plan_items ahora trae cajas_20kg_plan (ver usePlan.ts).
  const claveCachePlanes = (a: number, s: number) => `approban_cache_planes_general_v2_${a}_${s}`
  const [planes, setPlanes] = useState<PlanSemana[]>(() => leerCacheLocal<PlanSemana[]>(claveCachePlanes(anio, semana)) ?? [])
  const [loading, setLoading] = useState(() => leerCacheLocal<PlanSemana[]>(claveCachePlanes(anio, semana)) === null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const [columnas, setColumnas] = useState<string[]>([])
  const [celdas, setCeldas] = useState<Record<string, Record<string, string>>>({})
  const [nuevaReferencia, setNuevaReferencia] = useState('')
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map())

  const cargarPlanes = useCallback(async () => {
    const { data, error } = await conCacheLocal<PlanSemana[]>(claveCachePlanes(anio, semana), () =>
      supabase.from('planes_semana').select('*, items:plan_items(*)').eq('anio', anio).eq('semana', semana),
    )

    if (error) {
      setError(error)
    } else {
      setError(null)
      setPlanes(data ?? [])
    }
    setLoading(false)
  }, [anio, semana])

  useEffect(() => {
    const cacheado = leerCacheLocal<PlanSemana[]>(claveCachePlanes(anio, semana))
    if (cacheado !== null) {
      setPlanes(cacheado)
      setLoading(false)
    } else {
      setLoading(true)
    }
    cargarPlanes()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargarPlanes])

  useEffect(() => {
    const cols = new Set<string>()
    const grid: Record<string, Record<string, string>> = {}
    // Cuándo se agregó cada referencia por primera vez, para mantener el
    // orden en que se fueron agregando (hacia la derecha) en vez de
    // reordenar alfabéticamente cada vez que se guarda.
    const primeraVez: Record<string, string> = {}
    for (const p of planes) {
      grid[p.finca] = {}
      for (const it of p.items) {
        cols.add(it.referencia)
        grid[p.finca][it.referencia] = String(it.pallets_plan)
        if (!primeraVez[it.referencia] || it.created_at < primeraVez[it.referencia]) {
          primeraVez[it.referencia] = it.created_at
        }
      }
    }
    setColumnas((prev) => {
      // Conserva el orden de las columnas que el propio usuario ya tenía
      // en pantalla (incluye las que acaba de agregar y aún no guarda) y
      // solo agrega al final las que vienen nuevas desde la base de datos.
      const nuevas = Array.from(cols)
        .filter((c) => !prev.includes(c))
        .sort((a, b) => (primeraVez[a] ?? '').localeCompare(primeraVez[b] ?? ''))
      return [...prev.filter((c) => cols.has(c)), ...nuevas]
    })
    setCeldas(grid)
  }, [planes])

  function catalogoDe(marca: string) {
    return referencias.find((r) => r.marca === marca) ?? null
  }

  function setCelda(finca: string, referencia: string, valor: string) {
    setCeldas((prev) => ({ ...prev, [finca]: { ...prev[finca], [referencia]: valor } }))
  }

  function claveCelda(finca: string, referencia: string) {
    return `${finca}__${referencia}`
  }

  function enfocarCelda(filaIdx: number, colIdx: number) {
    const finca = fincas[filaIdx]?.nombre
    const referencia = columnas[colIdx]
    if (!finca || !referencia) return
    const input = inputRefs.current.get(claveCelda(finca, referencia))
    if (!input) return
    input.focus()
    input.select()
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  // Las flechas del teclado se mueven entre casillas, como en una hoja de
  // cálculo, en vez de solo mover el cursor dentro del número o depender
  // de la barra de desplazamiento.
  function onKeyDownCelda(e: KeyboardEvent<HTMLInputElement>, filaIdx: number, colIdx: number) {
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault()
        enfocarCelda(filaIdx, colIdx + 1)
        break
      case 'ArrowLeft':
        e.preventDefault()
        enfocarCelda(filaIdx, colIdx - 1)
        break
      case 'ArrowDown':
        e.preventDefault()
        enfocarCelda(filaIdx + 1, colIdx)
        break
      case 'ArrowUp':
        e.preventDefault()
        enfocarCelda(filaIdx - 1, colIdx)
        break
    }
  }

  function totalFilaPallets(finca: string) {
    return columnas.reduce((sum, ref) => sum + (Number(celdas[finca]?.[ref]) || 0), 0)
  }

  function totalColumnaPallets(referencia: string) {
    return fincas.reduce((sum, f) => sum + (Number(celdas[f.nombre]?.[referencia]) || 0), 0)
  }

  function totalColumnaCajas(referencia: string) {
    const cat = catalogoDe(referencia)
    if (!cat) return 0
    return fincas.reduce((sum, f) => {
      const valor = celdas[f.nombre]?.[referencia]
      if (!valor || valor.trim() === '') return sum
      return sum + Math.round((Number(valor) || 0) * cat.cajas_pallet)
    }, 0)
  }

  function totalColumnaCajas20kg(referencia: string) {
    const cat = catalogoDe(referencia)
    if (!cat) return 0
    return fincas.reduce((sum, f) => {
      const valor = celdas[f.nombre]?.[referencia]
      if (!valor || valor.trim() === '') return sum
      return sum + cajas20kgDe(Number(valor) || 0, cat)
    }, 0)
  }

  const totalGeneral = columnas.reduce((sum, ref) => sum + totalColumnaPallets(ref), 0)

  // Lo producido por todas las fincas juntas en esta semana/año, para poder
  // comparar el plan general contra la producción real (igual que el plan
  // por finca, pero sumando todas las fincas en vez de una sola).
  const { registros: produccionesSemana } = useProducciones({ semana })
  const producidoPorReferencia = useMemo(() => {
    const delAnio = produccionesSemana.filter((r) => r.fecha.slice(0, 4) === String(anio))
    const filas = flattenItems(delAnio)
    const map = new Map<string, number>()
    for (const f of filas) {
      map.set(f.referencia, (map.get(f.referencia) ?? 0) + f.cantidad_cajas)
    }
    return map
  }, [produccionesSemana, anio])
  const producido20kgPorReferencia = useMemo(() => {
    const delAnio = produccionesSemana.filter((r) => r.fecha.slice(0, 4) === String(anio))
    const filas = flattenItems(delAnio)
    const map = new Map<string, number>()
    for (const f of filas) {
      map.set(f.referencia, (map.get(f.referencia) ?? 0) + f.cajas_20kg)
    }
    return map
  }, [produccionesSemana, anio])

  function agregarColumna(e: FormEvent) {
    e.preventDefault()
    const marca = nuevaReferencia.trim().toUpperCase()
    if (!marca) return
    if (!referencias.some((r) => r.marca === marca)) {
      setError(`"${marca}" no es una referencia del catálogo.`)
      return
    }
    setError(null)
    if (!columnas.includes(marca)) setColumnas((prev) => [...prev, marca])
    setNuevaReferencia('')
  }

  async function quitarColumna(referencia: string) {
    if (!confirm(`¿Quitar "${referencia}" del plan general de todas las fincas en esta semana?`)) return
    const planIds = planes.map((p) => p.id)
    if (planIds.length > 0) {
      const { error } = await supabase.from('plan_items').delete().eq('referencia', referencia).in('plan_id', planIds)
      if (error) {
        alert(`No se pudo quitar: ${error.message}`)
        return
      }
    }
    setColumnas((prev) => prev.filter((c) => c !== referencia))
    await cargarPlanes()
  }

  async function guardarTodo() {
    if (!session?.user.id) return
    setGuardando(true)
    setError(null)
    try {
      const userId = session.user.id
      const planIdDe = new Map(planes.map((p) => [p.finca, p.id]))

      const inserts = fincas
        .filter((f) => !planIdDe.has(f.nombre))
        .filter((f) => columnas.some((ref) => (celdas[f.nombre]?.[ref] ?? '').trim() !== ''))
        .map((f) => ({ finca: f.nombre, semana, anio, user_id: userId }))

      if (inserts.length > 0) {
        const { data, error: insertError } = await supabase.from('planes_semana').insert(inserts).select('id, finca')
        if (insertError) throw insertError
        for (const nuevo of data ?? []) planIdDe.set(nuevo.finca, nuevo.id)
      }

      const itemsUpsert: { plan_id: string; referencia: string; pallets_plan: number; cajas_plan: number; cajas_20kg_plan: number }[] = []
      for (const f of fincas) {
        const planId = planIdDe.get(f.nombre)
        if (!planId) continue
        for (const ref of columnas) {
          const raw = celdas[f.nombre]?.[ref]
          if (raw === undefined || raw.trim() === '') continue
          const pallets = Number(raw)
          if (Number.isNaN(pallets) || pallets < 0) continue
          const cat = catalogoDe(ref)
          itemsUpsert.push({
            plan_id: planId,
            referencia: ref,
            pallets_plan: pallets,
            cajas_plan: cat ? Math.round(pallets * cat.cajas_pallet) : 0,
            cajas_20kg_plan: cajas20kgDe(pallets, cat),
          })
        }
      }

      if (itemsUpsert.length > 0) {
        const { error: upsertError } = await supabase
          .from('plan_items')
          .upsert(itemsUpsert, { onConflict: 'plan_id,referencia' })
        if (upsertError) throw upsertError
      }

      await cargarPlanes()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cuadrícula.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div>
      <p className="mb-6 text-sm text-gray-500">
        Ingresa de una vez los pallets meta de cada finca por referencia para una semana. Al guardar, se refleja
        automáticamente en el plan individual de cada finca (cajas meta se calcula sola).
      </p>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Semana</span>
          <select
            value={semana}
            onChange={(e) => setSemana(Number(e.target.value))}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          >
            {SEMANAS.map((s) => (
              <option key={s} value={s}>
                Semana {s}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Año</span>
          <input
            type="number"
            value={anio}
            onChange={(e) => setAnio(Number(e.target.value))}
            className="w-24 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </label>

        {escritura && (
          <button
            onClick={guardarTodo}
            disabled={guardando || loading}
            className="ml-auto rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : 'Guardar cuadrícula'}
          </button>
        )}
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
      ) : (
        <>
          <div className="mb-4 overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                  <th className="sticky left-0 z-10 bg-gray-50 py-2 pr-3 pl-4 font-medium">Finca</th>
                  {columnas.map((ref) => {
                    const cat = catalogoDe(ref)
                    return (
                      <th key={ref} className="min-w-[110px] px-2 py-2 text-center font-medium">
                        <div className="flex items-center justify-center gap-1">
                          <span>{ref}</span>
                          {escritura && (
                            <button
                              type="button"
                              onClick={() => quitarColumna(ref)}
                              title="Quitar esta referencia del plan general"
                              className="text-gray-300 hover:text-red-600"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        {cat && <div className="text-[10px] font-normal text-gray-400">{cat.cajas_pallet} cajas/pallet</div>}
                      </th>
                    )
                  })}
                  <th className="min-w-[100px] px-3 py-2 text-center font-medium">Total pallets</th>
                </tr>
              </thead>
              <tbody>
                {columnas.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-sm text-gray-500">
                      Aún no hay referencias en el plan general de esta semana. Agrega una abajo.
                    </td>
                  </tr>
                ) : (
                  fincas.map((f, filaIdx) => (
                    <tr key={f.nombre} className="border-b border-gray-100">
                      <td className="sticky left-0 z-10 bg-white py-1.5 pr-3 pl-4 font-medium text-gray-900">
                        {f.nombre}
                      </td>
                      {columnas.map((ref, colIdx) => {
                        const cat = catalogoDe(ref)
                        const valor = celdas[f.nombre]?.[ref] ?? ''
                        const pallets = Number(valor) || 0
                        const cajas = cat && valor.trim() !== '' ? Math.round(pallets * cat.cajas_pallet) : null
                        const cajas20kg = cat && valor.trim() !== '' ? cajas20kgDe(pallets, cat) : null
                        return (
                          <td key={ref} className="px-2 py-1.5 text-center">
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              disabled={!escritura}
                              value={valor}
                              onChange={(e) => setCelda(f.nombre, ref, e.target.value)}
                              onKeyDown={(e) => onKeyDownCelda(e, filaIdx, colIdx)}
                              ref={(el) => {
                                const clave = claveCelda(f.nombre, ref)
                                if (el) inputRefs.current.set(clave, el)
                                else inputRefs.current.delete(clave)
                              }}
                              className="w-20 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-center text-xs text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/15 disabled:bg-gray-100"
                            />
                            {cajas !== null && <div className="mt-0.5 text-[10px] text-gray-400">{cajas} cajas</div>}
                            {cajas20kg !== null && (
                              <div className="text-[10px] text-gray-400">{cajas20kg.toFixed(2)} cajas 20kg</div>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-3 py-1.5 text-center font-medium text-banex-700">
                        {totalFilaPallets(f.nombre).toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {columnas.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-banex-100 bg-banex-50/50 font-semibold text-banex-800">
                    <td className="sticky left-0 z-10 bg-banex-50 py-1.5 pr-3 pl-4">Total</td>
                    {columnas.map((ref) => (
                      <td key={ref} className="px-2 py-1.5 text-center">
                        {totalColumnaPallets(ref).toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-center">
                      {totalGeneral.toLocaleString('es', { maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {columnas.length > 0 && (
            <ResumenGlobalPorReferencia
              columnas={columnas}
              catalogoDe={catalogoDe}
              totalColumnaCajas={totalColumnaCajas}
              totalColumnaCajas20kg={totalColumnaCajas20kg}
              totalColumnaPallets={totalColumnaPallets}
              producidoPorReferencia={producidoPorReferencia}
              producido20kgPorReferencia={producido20kgPorReferencia}
            />
          )}

          {escritura && (
            <form onSubmit={agregarColumna} className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">Agregar referencia a la cuadrícula</span>
                  <input
                    type="text"
                    list="referencias-catalogo-general"
                    autoComplete="off"
                    value={nuevaReferencia}
                    onChange={(e) => setNuevaReferencia(e.target.value)}
                    placeholder="Escribe o elige una referencia"
                    className="w-56 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
                  />
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md"
                >
                  Agregar
                </button>
              </div>
              <datalist id="referencias-catalogo-general">
                {referencias.map((r) => (
                  <option key={r.marca} value={r.marca} />
                ))}
              </datalist>
            </form>
          )}
        </>
      )}
    </div>
  )
}

function ResumenGlobalPorReferencia({
  columnas,
  catalogoDe,
  totalColumnaCajas,
  totalColumnaCajas20kg,
  totalColumnaPallets,
  producidoPorReferencia,
  producido20kgPorReferencia,
}: {
  columnas: string[]
  catalogoDe: (marca: string) => Referencia | null
  totalColumnaCajas: (referencia: string) => number
  totalColumnaCajas20kg: (referencia: string) => number
  totalColumnaPallets: (referencia: string) => number
  producidoPorReferencia: Map<string, number>
  producido20kgPorReferencia: Map<string, number>
}) {
  const filas = columnas.map((ref) => {
    const cat = catalogoDe(ref)
    const cajasPlan = totalColumnaCajas(ref)
    const cajas20kgPlan = totalColumnaCajas20kg(ref)
    const palletsPlan = totalColumnaPallets(ref)
    const cajasProducidas = producidoPorReferencia.get(ref) ?? 0
    const cajas20kgProducidas = producido20kgPorReferencia.get(ref) ?? 0
    const palletsProducidos = cat && cat.cajas_pallet > 0 ? cajasProducidas / cat.cajas_pallet : null
    return {
      ref,
      cajasPlan,
      cajas20kgPlan,
      palletsPlan,
      cajasProducidas,
      cajas20kgProducidas,
      palletsProducidos,
      faltanteCajas: cajasPlan - cajasProducidas,
      faltanteCajas20kg: cajas20kgPlan - cajas20kgProducidas,
      faltantePallets: palletsProducidos !== null ? palletsPlan - palletsProducidos : null,
    }
  })

  const totalCajasPlan = filas.reduce((sum, f) => sum + f.cajasPlan, 0)
  const totalCajas20kgPlan = filas.reduce((sum, f) => sum + f.cajas20kgPlan, 0)
  const totalPalletsPlan = filas.reduce((sum, f) => sum + f.palletsPlan, 0)
  const totalCajasProducidas = filas.reduce((sum, f) => sum + f.cajasProducidas, 0)
  const totalCajas20kgProducidas = filas.reduce((sum, f) => sum + f.cajas20kgProducidas, 0)
  const totalPalletsProducidos = filas.reduce((sum, f) => sum + (f.palletsProducidos ?? 0), 0)
  const totalFaltanteCajas = totalCajasPlan - totalCajasProducidas
  const totalFaltanteCajas20kg = totalCajas20kgPlan - totalCajas20kgProducidas
  const totalFaltantePallets = totalPalletsPlan - totalPalletsProducidos

  function textoFaltante(valor: number, decimales: number) {
    return valor > 0 ? `Faltan ${valor.toFixed(decimales)}` : `Cumplido (+${(-valor).toFixed(decimales)})`
  }

  return (
    <div className="mb-6">
      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-banex-600 uppercase">
        <span className="h-3 w-0.5 shrink-0 rounded-full bg-banana-500" />
        Resumen global por referencia (todas las fincas)
      </h2>

      <div className="hidden overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm sm:block">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-gray-500">
              <th className="py-1.5 pr-3 pl-4 font-medium">Referencia</th>
              <th className="py-1.5 pr-3 font-medium">Pallets plan</th>
              <th className="py-1.5 pr-3 font-medium">Cajas plan</th>
              <th className="py-1.5 pr-3 font-medium">Cajas 20kg plan</th>
              <th className="py-1.5 pr-3 font-medium">Cajas producidas</th>
              <th className="py-1.5 pr-3 font-medium">Cajas 20kg producidas</th>
              <th className="py-1.5 pr-3 font-medium">Pallets producidos</th>
              <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante cajas</th>
              <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante cajas 20kg</th>
              <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante pallets</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.ref} className="border-b border-gray-100">
                <td className="py-1.5 pr-3 pl-4 font-medium text-gray-900">{f.ref}</td>
                <td className="py-1.5 pr-3">{f.palletsPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                <td className="py-1.5 pr-3">{f.cajasPlan.toLocaleString('es')}</td>
                <td className="py-1.5 pr-3">{f.cajas20kgPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                <td className="py-1.5 pr-3">{f.cajasProducidas.toLocaleString('es')}</td>
                <td className="py-1.5 pr-3">{f.cajas20kgProducidas.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                <td className="py-1.5 pr-3 text-gray-500">
                  {f.palletsProducidos !== null ? f.palletsProducidos.toFixed(2) : '—'}
                </td>
                <td className={`py-1.5 pr-3 font-medium ${f.faltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                  {textoFaltante(f.faltanteCajas, 0)}
                </td>
                <td className={`py-1.5 pr-3 font-medium ${f.faltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                  {textoFaltante(f.faltanteCajas20kg, 2)}
                </td>
                <td
                  className={`py-1.5 pr-3 font-medium ${
                    f.faltantePallets !== null && f.faltantePallets > 0 ? 'text-red-600' : 'text-banex-700'
                  }`}
                >
                  {f.faltantePallets === null ? '—' : textoFaltante(f.faltantePallets, 2)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-banex-100 bg-banex-50/50 font-semibold text-banex-800">
              <td className="py-1.5 pr-3 pl-4">Total</td>
              <td className="py-1.5 pr-3">{totalPalletsPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
              <td className="py-1.5 pr-3">{totalCajasPlan.toLocaleString('es')}</td>
              <td className="py-1.5 pr-3">{totalCajas20kgPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
              <td className="py-1.5 pr-3">{totalCajasProducidas.toLocaleString('es')}</td>
              <td className="py-1.5 pr-3">{totalCajas20kgProducidas.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
              <td className="py-1.5 pr-3">{totalPalletsProducidos.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
              <td className={`py-1.5 pr-3 ${totalFaltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                {textoFaltante(totalFaltanteCajas, 0)}
              </td>
              <td className={`py-1.5 pr-3 ${totalFaltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                {textoFaltante(totalFaltanteCajas20kg, 2)}
              </td>
              <td className={`py-1.5 pr-3 ${totalFaltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                {textoFaltante(totalFaltantePallets, 2)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex flex-col gap-3 sm:hidden">
        {filas.map((f) => (
          <div key={f.ref} className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
            <p className="mb-2 font-semibold text-gray-900">{f.ref}</p>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-gray-500">Pallets plan</dt>
              <dd className="text-right">{f.palletsPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</dd>
              <dt className="text-gray-500">Cajas plan</dt>
              <dd className="text-right text-gray-500">{f.cajasPlan.toLocaleString('es')}</dd>
              <dt className="text-gray-500">Cajas 20kg plan</dt>
              <dd className="text-right text-gray-500">
                {f.cajas20kgPlan.toLocaleString('es', { maximumFractionDigits: 2 })}
              </dd>
              <dt className="text-gray-500">Cajas producidas</dt>
              <dd className="text-right">{f.cajasProducidas.toLocaleString('es')}</dd>
              <dt className="text-gray-500">Cajas 20kg producidas</dt>
              <dd className="text-right">{f.cajas20kgProducidas.toLocaleString('es', { maximumFractionDigits: 2 })}</dd>
              <dt className="text-gray-500">Pallets producidos</dt>
              <dd className="text-right text-gray-500">
                {f.palletsProducidos !== null ? f.palletsProducidos.toFixed(2) : '—'}
              </dd>
              <dt className="text-gray-500">Faltante/Sobrante cajas</dt>
              <dd className={`text-right font-medium ${f.faltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                {textoFaltante(f.faltanteCajas, 0)}
              </dd>
              <dt className="text-gray-500">Faltante/Sobrante cajas 20kg</dt>
              <dd className={`text-right font-medium ${f.faltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                {textoFaltante(f.faltanteCajas20kg, 2)}
              </dd>
              <dt className="text-gray-500">Faltante/Sobrante pallets</dt>
              <dd
                className={`text-right font-medium ${
                  f.faltantePallets !== null && f.faltantePallets > 0 ? 'text-red-600' : 'text-banex-700'
                }`}
              >
                {f.faltantePallets === null ? '—' : textoFaltante(f.faltantePallets, 2)}
              </dd>
            </dl>
          </div>
        ))}
        <div className="rounded-xl border border-banex-100 bg-banex-50/50 p-3 shadow-sm">
          <p className="mb-2 font-semibold text-banex-800">Total</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
            <dt className="text-gray-500">Pallets plan</dt>
            <dd className="text-right font-medium text-banex-800">
              {totalPalletsPlan.toLocaleString('es', { maximumFractionDigits: 2 })}
            </dd>
            <dt className="text-gray-500">Cajas plan</dt>
            <dd className="text-right font-medium text-banex-800">{totalCajasPlan.toLocaleString('es')}</dd>
            <dt className="text-gray-500">Cajas 20kg plan</dt>
            <dd className="text-right font-medium text-banex-800">
              {totalCajas20kgPlan.toLocaleString('es', { maximumFractionDigits: 2 })}
            </dd>
            <dt className="text-gray-500">Cajas producidas</dt>
            <dd className="text-right font-medium text-banex-800">{totalCajasProducidas.toLocaleString('es')}</dd>
            <dt className="text-gray-500">Cajas 20kg producidas</dt>
            <dd className="text-right font-medium text-banex-800">
              {totalCajas20kgProducidas.toLocaleString('es', { maximumFractionDigits: 2 })}
            </dd>
            <dt className="text-gray-500">Pallets producidos</dt>
            <dd className="text-right font-medium text-banex-800">
              {totalPalletsProducidos.toLocaleString('es', { maximumFractionDigits: 2 })}
            </dd>
            <dt className="text-gray-500">Faltante/Sobrante cajas</dt>
            <dd className={`text-right font-medium ${totalFaltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
              {textoFaltante(totalFaltanteCajas, 0)}
            </dd>
            <dt className="text-gray-500">Faltante/Sobrante cajas 20kg</dt>
            <dd className={`text-right font-medium ${totalFaltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
              {textoFaltante(totalFaltanteCajas20kg, 2)}
            </dd>
            <dt className="text-gray-500">Faltante/Sobrante pallets</dt>
            <dd className={`text-right font-medium ${totalFaltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
              {textoFaltante(totalFaltantePallets, 2)}
            </dd>
          </dl>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// Pestaña "Plan Diario": misma cuadrícula finca × referencia que el plan
// semanal, pero por fecha (el pedido real que cada finca va a despachar un
// día dado) — solo para administrador. Se puede editar a mano o traer de
// una vez importando el Excel semanal de "Alineación de Cajas".
// ============================================================
function PlanDiarioTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { session } = useAuth()
  const { fincas: todasLasFincas } = useFincas()
  // Catálogo completo, solo para el selector "+ Agregar finca" — la tabla
  // en sí muestra únicamente las fincas ya programadas ese día (ver
  // fincasProgramadas), no todo el catálogo.
  const fincas = useMemo(
    () => [...todasLasFincas].sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [todasLasFincas],
  )
  const { referencias } = useReferencias()

  const [fecha, setFecha] = useState(fechaLocalHoy())
  const { planes, loading, error: errorCarga, refetch } = usePlanesDia(fecha)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [generandoImagen, setGenerandoImagen] = useState(false)

  const [columnas, setColumnas] = useState<string[]>([])
  const [celdas, setCeldas] = useState<Record<string, Record<string, string>>>({})
  const [nuevaReferencia, setNuevaReferencia] = useState('')
  const [nuevaFinca, setNuevaFinca] = useState('')
  const inputRefs = useRef<Map<string, HTMLInputElement>>(new Map())
  const capturaRef = useRef<HTMLDivElement>(null)

  const fincasProgramadas = useMemo(
    () => fincas.filter((f) => planes.some((p) => p.finca === f.nombre)),
    [fincas, planes],
  )
  const fincasDisponiblesParaAgregar = useMemo(
    () => fincas.filter((f) => !fincasProgramadas.includes(f)),
    [fincas, fincasProgramadas],
  )

  useEffect(() => {
    const cols = new Set<string>()
    const grid: Record<string, Record<string, string>> = {}
    const primeraVez: Record<string, string> = {}
    for (const p of planes) {
      grid[p.finca] = {}
      for (const it of p.items) {
        cols.add(it.referencia)
        grid[p.finca][it.referencia] = String(it.pallets_plan)
        if (!primeraVez[it.referencia] || it.created_at < primeraVez[it.referencia]) {
          primeraVez[it.referencia] = it.created_at
        }
      }
    }
    setColumnas((prev) => {
      const nuevas = Array.from(cols)
        .filter((c) => !prev.includes(c))
        .sort((a, b) => (primeraVez[a] ?? '').localeCompare(primeraVez[b] ?? ''))
      return [...prev.filter((c) => cols.has(c)), ...nuevas]
    })
    setCeldas(grid)
  }, [planes])

  function catalogoDe(marca: string) {
    return referencias.find((r) => r.marca === marca) ?? null
  }

  function setCelda(finca: string, referencia: string, valor: string) {
    setCeldas((prev) => ({ ...prev, [finca]: { ...prev[finca], [referencia]: valor } }))
  }

  function claveCelda(finca: string, referencia: string) {
    return `${finca}__${referencia}`
  }

  function enfocarCelda(filaIdx: number, colIdx: number) {
    const finca = fincasProgramadas[filaIdx]?.nombre
    const referencia = columnas[colIdx]
    if (!finca || !referencia) return
    const input = inputRefs.current.get(claveCelda(finca, referencia))
    if (!input) return
    input.focus()
    input.select()
    input.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  function onKeyDownCelda(e: KeyboardEvent<HTMLInputElement>, filaIdx: number, colIdx: number) {
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault()
        enfocarCelda(filaIdx, colIdx + 1)
        break
      case 'ArrowLeft':
        e.preventDefault()
        enfocarCelda(filaIdx, colIdx - 1)
        break
      case 'ArrowDown':
        e.preventDefault()
        enfocarCelda(filaIdx + 1, colIdx)
        break
      case 'ArrowUp':
        e.preventDefault()
        enfocarCelda(filaIdx - 1, colIdx)
        break
    }
  }

  function totalFilaPallets(finca: string) {
    return columnas.reduce((sum, ref) => sum + (Number(celdas[finca]?.[ref]) || 0), 0)
  }

  function totalColumnaPallets(referencia: string) {
    return fincasProgramadas.reduce((sum, f) => sum + (Number(celdas[f.nombre]?.[referencia]) || 0), 0)
  }

  const totalGeneral = columnas.reduce((sum, ref) => sum + totalColumnaPallets(ref), 0)

  function agregarColumna(e: FormEvent) {
    e.preventDefault()
    const marca = nuevaReferencia.trim().toUpperCase()
    if (!marca) return
    if (!referencias.some((r) => r.marca === marca)) {
      setError(`"${marca}" no es una referencia del catálogo.`)
      return
    }
    setError(null)
    if (!columnas.includes(marca)) setColumnas((prev) => [...prev, marca])
    setNuevaReferencia('')
  }

  async function quitarColumna(referencia: string) {
    if (!confirm(`¿Quitar "${referencia}" del plan diario de todas las fincas en esta fecha?`)) return
    const planIds = planes.map((p) => p.id)
    if (planIds.length > 0) {
      const { error } = await supabase.from('plan_dia_items').delete().eq('referencia', referencia).in('plan_id', planIds)
      if (error) {
        alert(`No se pudo quitar: ${error.message}`)
        return
      }
    }
    setColumnas((prev) => prev.filter((c) => c !== referencia))
    await refetch()
  }

  async function guardarTodo() {
    if (!session?.user.id) return
    setGuardando(true)
    setError(null)
    try {
      const planIdDe = new Map(planes.map((p) => [p.finca, p.id]))

      const itemsUpsert: { plan_id: string; referencia: string; pallets_plan: number; cajas_plan: number }[] = []
      for (const f of fincasProgramadas) {
        const planId = planIdDe.get(f.nombre)
        if (!planId) continue
        for (const ref of columnas) {
          const raw = celdas[f.nombre]?.[ref]
          if (raw === undefined || raw.trim() === '') continue
          const pallets = Number(raw)
          if (Number.isNaN(pallets) || pallets < 0) continue
          const cat = catalogoDe(ref)
          itemsUpsert.push({
            plan_id: planId,
            referencia: ref,
            pallets_plan: pallets,
            cajas_plan: cat ? Math.round(pallets * cat.cajas_pallet) : 0,
          })
        }
      }

      if (itemsUpsert.length > 0) {
        const { error: upsertError } = await supabase
          .from('plan_dia_items')
          .upsert(itemsUpsert, { onConflict: 'plan_id,referencia' })
        if (upsertError) throw upsertError
      }

      await refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cuadrícula.')
    } finally {
      setGuardando(false)
    }
  }

  // Agregar/quitar una finca del plan de este día: a diferencia del plan
  // semanal (donde cualquier finca con una celda llena se crea sola al
  // guardar), acá la cabecera planes_dia se crea/borra explícitamente, para
  // que la tabla solo muestre las fincas de verdad programadas ese día.
  async function agregarFinca(nombreFinca: string) {
    if (!session?.user.id) return
    setError(null)
    const { error } = await supabase.from('planes_dia').insert({ finca: nombreFinca, fecha, user_id: session.user.id })
    if (error) {
      setError(error.message)
      return
    }
    setNuevaFinca('')
    await refetch()
  }

  async function quitarFinca(nombreFinca: string) {
    if (!confirm(`¿Quitar "${nombreFinca}" del plan diario de ${fecha}? Se borran también sus referencias de ese día.`)) return
    const plan = planes.find((p) => p.finca === nombreFinca)
    if (!plan) return
    const { error } = await supabase.from('planes_dia').delete().eq('id', plan.id)
    if (error) {
      alert(`No se pudo quitar: ${error.message}`)
      return
    }
    await refetch()
  }

  // Imagen del cuadro (fincas programadas × marcas alineadas) para
  // compartir — mismo patrón ya usado para compartir el embolse
  // (RegistroEmbolsePage.tsx): domToBlob sobre el nodo de la tabla, con el
  // ancho/alto reales (no solo lo visible) para no recortar columnas.
  async function generarImagenPlan() {
    if (!capturaRef.current) return
    setGenerandoImagen(true)
    try {
      const { scrollWidth, scrollHeight } = capturaRef.current
      const blob = await domToBlob(capturaRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        width: scrollWidth,
        height: scrollHeight,
        style: { width: `${scrollWidth}px`, maxWidth: 'none' },
      })
      const nombreArchivo = `plan_diario_${fecha}.png`
      const file = new File([blob], nombreArchivo, { type: 'image/png' })
      await compartirOdescargarArchivo(file, { titulo: 'Plan Diario', texto: `Plan Diario - ${fecha}` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar la imagen.')
    } finally {
      setGenerandoImagen(false)
    }
  }

  return (
    <div>
      <p className="mb-6 text-sm text-gray-500">
        Pedido día a día por finca y referencia (complemento del plan semanal, solo para administrador). Edítalo a
        mano o impórtalo del Excel semanal de "Alineación de Cajas" (abajo). La tabla solo muestra las fincas ya
        programadas para esta fecha.
      </p>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Fecha</span>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </label>

        <div className="ml-auto flex flex-wrap gap-3">
          <button
            onClick={generarImagenPlan}
            disabled={generandoImagen || loading || fincasProgramadas.length === 0}
            className="rounded-lg border border-banex-200 bg-white px-5 py-2.5 text-sm font-semibold text-banex-700 shadow-sm transition-colors hover:bg-banex-50 disabled:opacity-50"
          >
            {generandoImagen ? 'Generando imagen...' : 'Generar imagen'}
          </button>
          {escritura && (
            <button
              onClick={guardarTodo}
              disabled={guardando || loading}
              className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : 'Guardar cuadrícula'}
            </button>
          )}
        </div>
      </div>

      {(error || errorCarga) && <p className="mb-4 text-sm text-red-600">{error ?? errorCarga}</p>}

      {loading ? (
        <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
      ) : (
        <>
          <div ref={capturaRef} className="mb-4 overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm p-2">
            <p className="px-2 pt-1 pb-2 text-sm font-semibold text-banex-900">Plan Diario — {fecha}</p>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                  <th className="sticky left-0 z-10 bg-gray-50 py-2 pr-3 pl-4 font-medium">Finca</th>
                  {columnas.map((ref) => {
                    const cat = catalogoDe(ref)
                    return (
                      <th key={ref} className="min-w-[110px] px-2 py-2 text-center font-medium">
                        <div className="flex items-center justify-center gap-1">
                          <span>{ref}</span>
                          {escritura && (
                            <button
                              type="button"
                              onClick={() => quitarColumna(ref)}
                              title="Quitar esta referencia del plan diario"
                              className="text-gray-300 hover:text-red-600"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        {cat && <div className="text-[10px] font-normal text-gray-400">{cat.cajas_pallet} cajas/pallet</div>}
                      </th>
                    )
                  })}
                  <th className="min-w-[100px] px-3 py-2 text-center font-medium">Total pallets</th>
                </tr>
              </thead>
              <tbody>
                {fincasProgramadas.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-sm text-gray-500">
                      No hay fincas programadas para esta fecha. Agrega una abajo, o importa el Excel.
                    </td>
                  </tr>
                ) : (
                  fincasProgramadas.map((f, filaIdx) => (
                    <tr key={f.nombre} className="border-b border-gray-100">
                      <td className="sticky left-0 z-10 bg-white py-1.5 pr-3 pl-4 font-medium text-gray-900">
                        <div className="flex items-center gap-1.5">
                          <span>{f.nombre}</span>
                          {escritura && (
                            <button
                              type="button"
                              onClick={() => quitarFinca(f.nombre)}
                              title="Quitar esta finca del plan diario"
                              className="text-gray-300 hover:text-red-600"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </td>
                      {columnas.map((ref, colIdx) => {
                        const cat = catalogoDe(ref)
                        const valor = celdas[f.nombre]?.[ref] ?? ''
                        const pallets = Number(valor) || 0
                        const cajas = cat && valor.trim() !== '' ? Math.round(pallets * cat.cajas_pallet) : null
                        return (
                          <td key={ref} className="px-2 py-1.5 text-center">
                            <input
                              type="number"
                              min={0}
                              step="0.1"
                              disabled={!escritura}
                              value={valor}
                              onChange={(e) => setCelda(f.nombre, ref, e.target.value)}
                              onKeyDown={(e) => onKeyDownCelda(e, filaIdx, colIdx)}
                              ref={(el) => {
                                const clave = claveCelda(f.nombre, ref)
                                if (el) inputRefs.current.set(clave, el)
                                else inputRefs.current.delete(clave)
                              }}
                              className="w-20 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-center text-xs text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/15 disabled:bg-gray-100"
                            />
                            {cajas !== null && <div className="mt-0.5 text-[10px] text-gray-400">{cajas} cajas</div>}
                          </td>
                        )
                      })}
                      <td className="px-3 py-1.5 text-center font-medium text-banex-700">
                        {totalFilaPallets(f.nombre).toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {columnas.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-banex-100 bg-banex-50/50 font-semibold text-banex-800">
                    <td className="sticky left-0 z-10 bg-banex-50 py-1.5 pr-3 pl-4">Total</td>
                    {columnas.map((ref) => (
                      <td key={ref} className="px-2 py-1.5 text-center">
                        {totalColumnaPallets(ref).toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-center">
                      {totalGeneral.toLocaleString('es', { maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {escritura && (
            <div className="mb-8 flex flex-wrap gap-4">
              <form onSubmit={agregarColumna} className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">Agregar referencia a la cuadrícula</span>
                    <input
                      type="text"
                      list="referencias-catalogo-diario"
                      autoComplete="off"
                      value={nuevaReferencia}
                      onChange={(e) => setNuevaReferencia(e.target.value)}
                      placeholder="Escribe o elige una referencia"
                      className="w-56 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
                    />
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md"
                  >
                    Agregar
                  </button>
                </div>
                <datalist id="referencias-catalogo-diario">
                  {referencias.map((r) => (
                    <option key={r.marca} value={r.marca} />
                  ))}
                </datalist>
              </form>

              <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">Agregar finca a esta fecha</span>
                  <div className="flex flex-wrap items-end gap-3">
                    <select
                      value={nuevaFinca}
                      onChange={(e) => setNuevaFinca(e.target.value)}
                      className="w-56 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
                    >
                      <option value="">Selecciona una finca</option>
                      {fincasDisponiblesParaAgregar.map((f) => (
                        <option key={f.nombre} value={f.nombre}>
                          {f.nombre}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => nuevaFinca && agregarFinca(nuevaFinca)}
                      disabled={!nuevaFinca}
                      className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
                    >
                      Agregar
                    </button>
                  </div>
                </label>
              </div>
            </div>
          )}
        </>
      )}

      {escritura && (
        <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Importar Excel (Alineación de Cajas)</SectionHeading>
          <ImportarPlanDiaExcelTab fincasConocidas={fincas.map((f) => f.nombre)} referencias={referencias} onImportado={refetch} />
        </div>
      )}
    </div>
  )
}

// ============================================================
// Zona de arrastrar-y-soltar para el Excel de "Alineación de Cajas", mismo
// patrón de vista previa/confirmar que ya usa la pestaña "Importar Excel"
// de la Escalera de producción (src/pages/EscaleraProduccionPage.tsx).
// ============================================================
function ImportarPlanDiaExcelTab({
  fincasConocidas,
  referencias,
  onImportado,
}: {
  fincasConocidas: string[]
  referencias: Referencia[]
  onImportado: () => Promise<void>
}) {
  const { session } = useAuth()
  const [arrastrando, setArrastrando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacionPlanDia | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [progreso, setProgreso] = useState<string[]>([])
  const [guardadoOk, setGuardadoOk] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function procesarArchivo(file: File) {
    setError(null)
    setResultado(null)
    setGuardadoOk(false)
    setProgreso([])
    setNombreArchivo(file.name)

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError(
        'Ese archivo no es .xlsx (puede ser .xlsb, el formato binario de Excel). Ábrelo en Excel y usa Archivo → Guardar como → "Libro de Excel (*.xlsx)", y sube ese archivo.',
      )
      return
    }

    setProcesando(true)
    try {
      const workbook = await leerLibroExcel(file)
      const procesado = procesarLibroPlanDia(workbook, fincasConocidas, referencias)
      setResultado(procesado)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo. ¿Seguro que es el aviso de corte en .xlsx?')
    } finally {
      setProcesando(false)
    }
  }

  async function confirmarImportacion() {
    const userId = session?.user.id
    if (!resultado || !userId) return
    setError(null)
    setGuardando(true)
    try {
      await guardarImportacionPlanDia(supabase, resultado, userId, (mensaje) => setProgreso((prev) => [...prev, mensaje]))
      await onImportado()
      setGuardadoOk(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la importación.')
    } finally {
      setGuardando(false)
    }
  }

  function limpiar() {
    setResultado(null)
    setNombreArchivo(null)
    setError(null)
    setProgreso([])
    setGuardadoOk(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const totalPallets = resultado ? resultado.filas.reduce((sum, f) => sum + f.pallets, 0) : 0

  return (
    <div>
      <p className="mb-4 text-sm text-gray-500">
        Arrastra aquí el Excel de "Alineación de Cajas" (aviso de corte de la semana, formato <strong>.xlsx</strong>)
        para traer de una vez el pedido día a día de todas las fincas que reconozca. Puedes subir el mismo archivo las
        veces que quieras: siempre actualiza, no duplica.
      </p>

      {!resultado && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setArrastrando(true)
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => {
            e.preventDefault()
            setArrastrando(false)
            const file = e.dataTransfer.files?.[0]
            if (file) procesarArchivo(file)
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
            arrastrando ? 'border-banex-500 bg-banex-50' : 'border-gray-300 bg-white hover:border-banex-300 hover:bg-banex-50/40'
          }`}
        >
          <span className="mb-2 text-3xl">📥</span>
          <p className="text-sm font-medium text-gray-700">
            {procesando ? 'Leyendo archivo...' : 'Arrastra el archivo .xlsx aquí, o haz clic para elegirlo'}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) procesarArchivo(file)
            }}
          />
        </div>
      )}

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {resultado && !guardadoOk && (
        <div className="mt-4 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Vista previa — {nombreArchivo}</SectionHeading>
          <p className="mb-3 text-sm text-gray-600">
            {resultado.filas.length.toLocaleString('es')} línea(s) de plan, {totalPallets.toLocaleString('es')} pallets en
            total, en {resultado.fechasDetectadas.length} fecha(s): {resultado.fechasDetectadas.join(', ')}. Revisa que
            los números cuadren antes de confirmar.
          </p>
          {resultado.resumenSemanal && (
            <p className="mb-3 text-sm text-gray-600">
              También actualizará el <strong>Plan semanal</strong> (Semana {resultado.resumenSemanal.semana}/
              {resultado.resumenSemanal.anio}) con el consolidado de{' '}
              {resultado.resumenSemanal.filas.length.toLocaleString('es')} línea(s) — la suma de lo programado día a día
              por finca y marca.
            </p>
          )}
          {resultado.fincasOmitidas.length > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              Fincas del Excel que no calzaron con el catálogo (no se importaron): {resultado.fincasOmitidas.join(', ')}
            </p>
          )}
          {resultado.columnasOmitidas.length > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              Referencias del Excel que no calzaron con el catálogo (no se importaron): {resultado.columnasOmitidas.join(', ')}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={confirmarImportacion}
              disabled={guardando}
              className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : 'Confirmar e importar'}
            </button>
            <button
              onClick={limpiar}
              disabled={guardando}
              className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
          {progreso.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-xs text-gray-500">
              {progreso.map((linea, i) => (
                <li key={i}>{linea}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {guardadoOk && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-800">
            ✅ Importación guardada. Cambia la fecha arriba para revisar cualquiera de los días importados
            {resultado?.resumenSemanal
              ? `, y revisa "Plan semanal" (Semana ${resultado.resumenSemanal.semana}/${resultado.resumenSemanal.anio}) para ver el consolidado.`
              : '.'}
          </p>
          <button
            onClick={limpiar}
            className="mt-3 rounded-lg border border-green-300 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
          >
            Importar otro archivo
          </button>
        </div>
      )}
    </div>
  )
}
