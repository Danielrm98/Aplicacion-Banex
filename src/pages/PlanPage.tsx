import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from '../lib/supabaseClient'
import { getIsoWeek } from '../lib/isoWeek'
import { useReferencias } from '../lib/useReferencias'
import { useFincas } from '../lib/useFincas'
import { useProducciones } from '../lib/useProducciones'
import { usePlan } from '../lib/usePlan'
import { flattenItems } from '../lib/aggregations'
import { obtenerFincaActual } from '../lib/fincaActual'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { puedeEscribir, usePerfil } from '../lib/usePerfil'
import { useDraftState } from '../lib/useDraftState'
import type { PlanItem } from '../types/plan'
import type { Referencia } from '../types/produccion'
import SectionHeading from '../components/SectionHeading'
import TabButton from '../components/TabButton'
import CumplimientoSemanalTab from '../components/CumplimientoSemanalTab'

const SEMANAS = Array.from({ length: 53 }, (_, i) => i + 1)

// Cajas equivalentes de 20kg de una meta en pallets, con el mismo criterio
// (cajas/pallet × factor de conversión de la referencia) que ya usa
// Registrar para la producción real.
function cajas20kgDe(pallets: number, cat: Referencia | null): number {
  if (!cat) return 0
  return Math.round(pallets * cat.cajas_pallet * cat.factor_conversion * 100) / 100
}

export default function PlanPage() {
  const { fincas: todasLasFincas } = useFincas()
  const { perfil, fincas: fincasAsignadas } = usePerfil()
  const esOperador = perfil?.rol === 'operador'
  const esAdminLectura = perfil?.rol === 'admin_lectura'
  const esAdmin = perfil?.rol === 'admin'
  const escritura = puedeEscribir(perfil)
  const [vista, setVista] = useState<'plan' | 'cumplimiento'>('plan')
  // El admin_lectura solo ve las fincas que se le asignaron (igual que un
  // operador), aunque internamente no sea uno.
  const fincasDisponibles =
    esOperador || esAdminLectura ? todasLasFincas.filter((f) => fincasAsignadas.includes(f.nombre)) : todasLasFincas
  // Con una sola finca asignada, el operador la ve fija (como siempre); con
  // varias, puede elegir entre las suyas igual que un administrador.
  const fincaUnicaOperador = esOperador && fincasAsignadas.length === 1 ? fincasAsignadas[0] : null
  const [finca, setFinca] = useState<string>(() => obtenerFincaActual() ?? '')
  const [semana, setSemana] = useState<number>(() => getIsoWeek(fechaLocalHoy()))
  const [anio, setAnio] = useState<number>(new Date().getFullYear())

  useEffect(() => {
    if (fincaUnicaOperador) {
      if (finca !== fincaUnicaOperador) setFinca(fincaUnicaOperador)
      return
    }
    if (fincasDisponibles.length === 0) return
    if (finca && fincasDisponibles.some((f) => f.nombre === finca)) return
    const guardada = obtenerFincaActual()
    setFinca(
      guardada && fincasDisponibles.some((f) => f.nombre === guardada) ? guardada : fincasDisponibles[0].nombre,
    )
  }, [fincasDisponibles, finca, fincaUnicaOperador])

  const { referencias } = useReferencias()
  const { registros, loading: prodLoading } = useProducciones({ semana, finca })
  const { plan, loading, error, refetch } = usePlan({ finca, semana, anio })

  const producidoMap = useMemo(() => {
    const delAnio = registros.filter((r) => r.fecha.slice(0, 4) === String(anio))
    const filas = flattenItems(delAnio)
    const map = new Map<string, number>()
    for (const f of filas) {
      map.set(f.referencia, (map.get(f.referencia) ?? 0) + f.cantidad_cajas)
    }
    return map
  }, [registros, anio])

  const producido20kgMap = useMemo(() => {
    const delAnio = registros.filter((r) => r.fecha.slice(0, 4) === String(anio))
    const filas = flattenItems(delAnio)
    const map = new Map<string, number>()
    for (const f of filas) {
      map.set(f.referencia, (map.get(f.referencia) ?? 0) + f.cajas_20kg)
    }
    return map
  }, [registros, anio])

  function catalogoDe(marca: string) {
    return referencias.find((r) => r.marca === marca) ?? null
  }

  async function crearPlan() {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const { error: insertError } = await supabase
      .from('planes_semana')
      .insert({ finca, semana, anio, user_id: user.id })

    if (insertError) {
      alert(`No se pudo crear el plan: ${insertError.message}`)
      return
    }
    refetch()
  }

  async function eliminarPlan() {
    if (!plan) return
    if (!confirm(`¿Eliminar el plan completo de ${finca} - semana ${semana}/${anio}?`)) return
    const { error: deleteError } = await supabase.from('planes_semana').delete().eq('id', plan.id)
    if (deleteError) {
      alert(`No se pudo eliminar: ${deleteError.message}`)
      return
    }
    refetch()
  }

  const planReferencias = new Set(plan?.items.map((it) => it.referencia) ?? [])
  const adicionales = Array.from(producidoMap.entries()).filter(([ref]) => !planReferencias.has(ref))

  // Una referencia producida fuera del plan se agrega sola como línea con meta
  // en 0, para que la finca no tenga que hacerlo a mano cada vez. Mientras el
  // plan o la producción todavía están cargando (p. ej. justo después de
  // cambiar de finca) `registros`/`plan` pueden traer datos de la selección
  // anterior; sin este guard se insertaban referencias de OTRA finca por error.
  const agregandoAutoRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!plan || loading || prodLoading || adicionales.length === 0) return
    if (plan.finca !== finca || plan.semana !== semana || plan.anio !== anio) return
    const pendientes = adicionales
      .map(([referencia]) => referencia)
      .filter((referencia) => !agregandoAutoRef.current.has(referencia))
    if (pendientes.length === 0) return

    pendientes.forEach((referencia) => agregandoAutoRef.current.add(referencia))
    supabase
      .from('plan_items')
      .insert(
        pendientes.map((referencia) => ({ plan_id: plan.id, referencia, pallets_plan: 0, cajas_plan: 0, cajas_20kg_plan: 0 })),
      )
      .then(({ error }) => {
        pendientes.forEach((referencia) => agregandoAutoRef.current.delete(referencia))
        if (!error) refetch()
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, loading, prodLoading, finca, semana, anio, adicionales.map(([ref]) => ref).join(',')])

  const totalPalletsPlan = plan?.items.reduce((sum, it) => sum + it.pallets_plan, 0) ?? 0
  const totalCajasPlan = plan?.items.reduce((sum, it) => sum + it.cajas_plan, 0) ?? 0
  const totalCajas20kgPlan = plan?.items.reduce((sum, it) => sum + (it.cajas_20kg_plan ?? 0), 0) ?? 0
  const totalCajasProducidas = plan?.items.reduce((sum, it) => sum + (producidoMap.get(it.referencia) ?? 0), 0) ?? 0
  const totalCajas20kgProducidas = plan?.items.reduce((sum, it) => sum + (producido20kgMap.get(it.referencia) ?? 0), 0) ?? 0
  const totalPalletsProducidos =
    plan?.items.reduce((sum, it) => {
      const cajasPallet = catalogoDe(it.referencia)?.cajas_pallet ?? null
      const cajasProducidas = producidoMap.get(it.referencia) ?? 0
      return sum + (cajasPallet ? cajasProducidas / cajasPallet : 0)
    }, 0) ?? 0
  const totalFaltanteCajas = totalCajasPlan - totalCajasProducidas
  const totalFaltanteCajas20kg = totalCajas20kgPlan - totalCajas20kgProducidas
  const totalFaltantePallets = totalPalletsPlan - totalPalletsProducidos

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Plan semanal</h1>
      <p className="mb-6 text-sm text-gray-500">
        Meta de pallets por referencia para una finca en una semana (las cajas se calculan solas), y su
        cumplimiento frente a la producción real.
      </p>

      {esAdmin && (
        <div className="mb-6 flex gap-1 border-b border-gray-200">
          <TabButton active={vista === 'plan'} onClick={() => setVista('plan')}>
            Plan por finca
          </TabButton>
          <TabButton active={vista === 'cumplimiento'} onClick={() => setVista('cumplimiento')}>
            Cumplimiento semanal
          </TabButton>
        </div>
      )}

      {vista === 'cumplimiento' && esAdmin ? (
        <CumplimientoSemanalTab />
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Finca</span>
            <select
              value={finca}
              disabled={!!fincaUnicaOperador}
              onChange={(e) => setFinca(e.target.value)}
              className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {fincaUnicaOperador ? (
                <option value={finca}>{finca}</option>
              ) : (
                fincasDisponibles.map((f) => (
                  <option key={f.nombre} value={f.nombre}>
                    {f.nombre}
                  </option>
                ))
              )}
            </select>
          </label>
  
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
        </div>
  
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : !plan ? (
          <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-6 text-center">
            <p className="mb-3 text-sm text-gray-600">
              Aún no hay plan para <strong>{finca}</strong>, semana {semana}/{anio}.
            </p>
            {escritura && (
              <button
                onClick={crearPlan}
                className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md"
              >
                Crear plan
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-banex-800">
                {finca} · Semana {semana}/{anio}
              </h2>
              {escritura && (
                <button
                  onClick={eliminarPlan}
                  className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                >
                  Eliminar plan
                </button>
              )}
            </div>
  
            <div className="hidden sm:mb-4 sm:block sm:overflow-x-auto sm:rounded-xl sm:border sm:border-gray-100 sm:bg-white sm:shadow-sm sm:p-4">
              <table className="w-full min-w-[820px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-gray-500">
                    <th className="py-1.5 pr-3 font-medium">Referencia</th>
                    <th className="py-1.5 pr-3 font-medium">Pallets plan</th>
                    <th className="py-1.5 pr-3 font-medium">Cajas plan</th>
                    <th className="py-1.5 pr-3 font-medium">Cajas 20kg plan</th>
                    <th className="py-1.5 pr-3 font-medium">Cajas producidas</th>
                    <th className="py-1.5 pr-3 font-medium">Cajas 20kg producidas</th>
                    <th className="py-1.5 pr-3 font-medium">Pallets producidos</th>
                    <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante cajas</th>
                    <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante cajas 20kg</th>
                    <th className="py-1.5 pr-3 font-medium">Faltante/Sobrante pallets</th>
                    <th className="py-1.5 pr-3 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {plan.items.map((item) => (
                    <PlanItemRow
                      key={item.id}
                      item={item}
                      cat={catalogoDe(item.referencia)}
                      cajasProducidas={producidoMap.get(item.referencia) ?? 0}
                      cajas20kgProducidas={producido20kgMap.get(item.referencia) ?? 0}
                      escritura={escritura}
                      onChanged={refetch}
                    />
                  ))}
                  {plan.items.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-6 text-center text-sm text-gray-500">
                        Este plan todavía no tiene referencias. Agrega una abajo.
                      </td>
                    </tr>
                  )}
                </tbody>
                {plan.items.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-banex-100 bg-banex-50/50 font-semibold text-banex-800">
                      <td className="py-1.5 pr-3">Total</td>
                      <td className="py-1.5 pr-3">{totalPalletsPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                      <td className="py-1.5 pr-3">{totalCajasPlan.toLocaleString('es')}</td>
                      <td className="py-1.5 pr-3">{totalCajas20kgPlan.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                      <td className="py-1.5 pr-3">{totalCajasProducidas.toLocaleString('es')}</td>
                      <td className="py-1.5 pr-3">
                        {totalCajas20kgProducidas.toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-1.5 pr-3">
                        {totalPalletsProducidos.toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                      <td className={`py-1.5 pr-3 ${totalFaltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                        {totalFaltanteCajas > 0 ? `Faltan ${totalFaltanteCajas}` : `Cumplido (+${-totalFaltanteCajas})`}
                      </td>
                      <td className={`py-1.5 pr-3 ${totalFaltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                        {totalFaltanteCajas20kg > 0
                          ? `Faltan ${totalFaltanteCajas20kg.toFixed(2)}`
                          : `Cumplido (+${(-totalFaltanteCajas20kg).toFixed(2)})`}
                      </td>
                      <td className={`py-1.5 pr-3 ${totalFaltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                        {totalFaltantePallets > 0
                          ? `Faltan ${totalFaltantePallets.toFixed(2)}`
                          : `Cumplido (+${(-totalFaltantePallets).toFixed(2)})`}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
  
            <div className="mb-4 flex flex-col gap-3 sm:hidden">
              {plan.items.length === 0 ? (
                <p className="rounded-xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm">
                  Este plan todavía no tiene referencias. Agrega una abajo.
                </p>
              ) : (
                <>
                  {plan.items.map((item) => (
                    <PlanItemCard
                      key={item.id}
                      item={item}
                      cat={catalogoDe(item.referencia)}
                      cajasProducidas={producidoMap.get(item.referencia) ?? 0}
                      cajas20kgProducidas={producido20kgMap.get(item.referencia) ?? 0}
                      escritura={escritura}
                      onChanged={refetch}
                    />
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
                      <dd className="text-right font-medium text-banex-800">
                        {totalCajasProducidas.toLocaleString('es')}
                      </dd>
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
                        {totalFaltanteCajas > 0 ? `Faltan ${totalFaltanteCajas}` : `Cumplido (+${-totalFaltanteCajas})`}
                      </dd>
                      <dt className="text-gray-500">Faltante/Sobrante cajas 20kg</dt>
                      <dd className={`text-right font-medium ${totalFaltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                        {totalFaltanteCajas20kg > 0
                          ? `Faltan ${totalFaltanteCajas20kg.toFixed(2)}`
                          : `Cumplido (+${(-totalFaltanteCajas20kg).toFixed(2)})`}
                      </dd>
                      <dt className="text-gray-500">Faltante/Sobrante pallets</dt>
                      <dd className={`text-right font-medium ${totalFaltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
                        {totalFaltantePallets > 0
                          ? `Faltan ${totalFaltantePallets.toFixed(2)}`
                          : `Cumplido (+${(-totalFaltantePallets).toFixed(2)})`}
                      </dd>
                    </dl>
                  </div>
                </>
              )}
            </div>
  
            {escritura && <AddPlanItemForm planId={plan.id} existentes={planReferencias} onAdded={refetch} />}
  
            {adicionales.length > 0 && (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
                <h3 className="mb-2 text-sm font-semibold text-amber-900">Producido sin plan asignado</h3>
                <p className="mb-2 text-xs text-amber-800">
                  Se están agregando solas a la tabla de arriba, con meta en 0 pallets/cajas.
                </p>
                <div className="flex flex-col gap-1.5">
                  {adicionales.map(([referencia, cajas]) => (
                    <div key={referencia} className="rounded-lg bg-white px-3 py-2 text-sm shadow-sm">
                      <strong className="text-gray-900">{referencia}</strong>
                      <span className="text-gray-500"> — {cajas} cajas producidas, no estaba en el plan</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        </>
      )}
    </div>
  )
}

function PlanItemRow({
  item,
  cat,
  cajasProducidas,
  cajas20kgProducidas,
  escritura,
  onChanged,
}: {
  item: PlanItem
  cat: Referencia | null
  cajasProducidas: number
  cajas20kgProducidas: number
  escritura: boolean
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draftPallets, setDraftPallets] = useState(item.pallets_plan)
  const [busy, setBusy] = useState(false)

  const cajasPallet = cat?.cajas_pallet ?? null
  const palletsProducidos = cajasPallet ? cajasProducidas / cajasPallet : null
  const faltanteCajas = item.cajas_plan - cajasProducidas
  const faltanteCajas20kg = (item.cajas_20kg_plan ?? 0) - cajas20kgProducidas
  const faltantePallets = cajasPallet ? item.pallets_plan - cajasProducidas / cajasPallet : null

  async function save() {
    setBusy(true)
    const cajasCalculadas = cajasPallet ? Math.round(draftPallets * cajasPallet) : 0
    const { error } = await supabase
      .from('plan_items')
      .update({ pallets_plan: draftPallets, cajas_plan: cajasCalculadas, cajas_20kg_plan: cajas20kgDe(draftPallets, cat) })
      .eq('id', item.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo guardar: ${error.message}`)
      return
    }
    setEditing(false)
    onChanged()
  }

  async function remove() {
    if (!confirm(`¿Quitar "${item.referencia}" del plan?`)) return
    setBusy(true)
    const { error } = await supabase.from('plan_items').delete().eq('id', item.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo eliminar: ${error.message}`)
      return
    }
    onChanged()
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 pr-3 font-medium text-gray-900">{item.referencia}</td>
      <td className="py-1.5 pr-3">
        {editing ? (
          <input
            type="number"
            min={0}
            step="0.1"
            value={draftPallets}
            onChange={(e) => setDraftPallets(Number(e.target.value))}
            className="w-24 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-xs text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/15"
          />
        ) : (
          item.pallets_plan
        )}
      </td>
      <td className="py-1.5 pr-3 text-gray-500">
        {editing
          ? cajasPallet
            ? Math.round(draftPallets * cajasPallet)
            : '—'
          : item.cajas_plan}
      </td>
      <td className="py-1.5 pr-3 text-gray-500">
        {editing ? (cat ? cajas20kgDe(draftPallets, cat).toFixed(2) : '—') : (item.cajas_20kg_plan ?? 0).toFixed(2)}
      </td>
      <td className="py-1.5 pr-3">{cajasProducidas}</td>
      <td className="py-1.5 pr-3">{cajas20kgProducidas.toFixed(2)}</td>
      <td className="py-1.5 pr-3 text-gray-500">{palletsProducidos !== null ? palletsProducidos.toFixed(2) : '—'}</td>
      <td className={`py-1.5 pr-3 font-medium ${faltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
        {faltanteCajas > 0 ? `Faltan ${faltanteCajas}` : `Cumplido (+${-faltanteCajas})`}
      </td>
      <td className={`py-1.5 pr-3 font-medium ${faltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
        {faltanteCajas20kg > 0 ? `Faltan ${faltanteCajas20kg.toFixed(2)}` : `Cumplido (+${(-faltanteCajas20kg).toFixed(2)})`}
      </td>
      <td className={`py-1.5 pr-3 font-medium ${faltantePallets !== null && faltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
        {faltantePallets === null ? '—' : faltantePallets > 0 ? `Faltan ${faltantePallets.toFixed(2)}` : `Cumplido (+${(-faltantePallets).toFixed(2)})`}
      </td>
      <td className="flex gap-2 py-1.5 pr-3 whitespace-nowrap">
        {escritura &&
          (editing ? (
            <>
              <button
                onClick={save}
                disabled={busy}
                className="rounded-md bg-banex-600 px-2 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
              >
                Guardar
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50"
              >
                Cancelar
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => {
                  setDraftPallets(item.pallets_plan)
                  setEditing(true)
                }}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
              >
                Editar
              </button>
              <button
                onClick={remove}
                disabled={busy}
                className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
              >
                Eliminar
              </button>
            </>
          ))}
      </td>
    </tr>
  )
}

function PlanItemCard({
  item,
  cat,
  cajasProducidas,
  cajas20kgProducidas,
  escritura,
  onChanged,
}: {
  item: PlanItem
  cat: Referencia | null
  cajasProducidas: number
  cajas20kgProducidas: number
  escritura: boolean
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draftPallets, setDraftPallets] = useState(item.pallets_plan)
  const [busy, setBusy] = useState(false)

  const cajasPallet = cat?.cajas_pallet ?? null
  const palletsProducidos = cajasPallet ? cajasProducidas / cajasPallet : null
  const faltanteCajas = item.cajas_plan - cajasProducidas
  const faltanteCajas20kg = (item.cajas_20kg_plan ?? 0) - cajas20kgProducidas
  const faltantePallets = cajasPallet ? item.pallets_plan - cajasProducidas / cajasPallet : null
  const cajasPlanMostrado = editing ? (cajasPallet ? Math.round(draftPallets * cajasPallet) : null) : item.cajas_plan
  const cajas20kgMostrado = editing ? (cat ? cajas20kgDe(draftPallets, cat) : null) : (item.cajas_20kg_plan ?? 0)

  async function save() {
    setBusy(true)
    const cajasCalculadas = cajasPallet ? Math.round(draftPallets * cajasPallet) : 0
    const { error } = await supabase
      .from('plan_items')
      .update({ pallets_plan: draftPallets, cajas_plan: cajasCalculadas, cajas_20kg_plan: cajas20kgDe(draftPallets, cat) })
      .eq('id', item.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo guardar: ${error.message}`)
      return
    }
    setEditing(false)
    onChanged()
  }

  async function remove() {
    if (!confirm(`¿Quitar "${item.referencia}" del plan?`)) return
    setBusy(true)
    const { error } = await supabase.from('plan_items').delete().eq('id', item.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo eliminar: ${error.message}`)
      return
    }
    onChanged()
  }

  return (
    <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-semibold text-gray-900">{item.referencia}</span>
        <div className="flex gap-2">
          {escritura &&
            (editing ? (
              <>
                <button
                  onClick={save}
                  disabled={busy}
                  className="rounded-md bg-banex-600 px-2 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
                >
                  Guardar
                </button>
                <button
                  onClick={() => setEditing(false)}
                  className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-50"
                >
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setDraftPallets(item.pallets_plan)
                    setEditing(true)
                  }}
                  className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
                >
                  Editar
                </button>
                <button
                  onClick={remove}
                  disabled={busy}
                  className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
                >
                  Eliminar
                </button>
              </>
            ))}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
        <dt className="text-gray-500">Pallets plan</dt>
        <dd className="text-right">
          {editing ? (
            <input
              type="number"
              min={0}
              step="0.1"
              value={draftPallets}
              onChange={(e) => setDraftPallets(Number(e.target.value))}
              className="w-24 rounded-md border border-gray-200 bg-gray-50 px-2 py-1 text-right text-xs text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/15"
            />
          ) : (
            item.pallets_plan
          )}
        </dd>

        <dt className="text-gray-500">Cajas plan</dt>
        <dd className="text-right text-gray-500">{cajasPlanMostrado ?? '—'}</dd>

        <dt className="text-gray-500">Cajas 20kg plan</dt>
        <dd className="text-right text-gray-500">{cajas20kgMostrado !== null ? cajas20kgMostrado.toFixed(2) : '—'}</dd>

        <dt className="text-gray-500">Cajas producidas</dt>
        <dd className="text-right">{cajasProducidas}</dd>

        <dt className="text-gray-500">Cajas 20kg producidas</dt>
        <dd className="text-right">{cajas20kgProducidas.toFixed(2)}</dd>

        <dt className="text-gray-500">Pallets producidos</dt>
        <dd className="text-right text-gray-500">{palletsProducidos !== null ? palletsProducidos.toFixed(2) : '—'}</dd>

        <dt className="text-gray-500">Faltante/Sobrante cajas</dt>
        <dd className={`text-right font-medium ${faltanteCajas > 0 ? 'text-red-600' : 'text-banex-700'}`}>
          {faltanteCajas > 0 ? `Faltan ${faltanteCajas}` : `Cumplido (+${-faltanteCajas})`}
        </dd>

        <dt className="text-gray-500">Faltante/Sobrante cajas 20kg</dt>
        <dd className={`text-right font-medium ${faltanteCajas20kg > 0 ? 'text-red-600' : 'text-banex-700'}`}>
          {faltanteCajas20kg > 0 ? `Faltan ${faltanteCajas20kg.toFixed(2)}` : `Cumplido (+${(-faltanteCajas20kg).toFixed(2)})`}
        </dd>

        <dt className="text-gray-500">Faltante/Sobrante pallets</dt>
        <dd className={`text-right font-medium ${faltantePallets !== null && faltantePallets > 0 ? 'text-red-600' : 'text-banex-700'}`}>
          {faltantePallets === null
            ? '—'
            : faltantePallets > 0
              ? `Faltan ${faltantePallets.toFixed(2)}`
              : `Cumplido (+${(-faltantePallets).toFixed(2)})`}
        </dd>
      </dl>
    </div>
  )
}

function AddPlanItemForm({
  planId,
  existentes,
  onAdded,
}: {
  planId: string
  existentes: Set<string>
  onAdded: () => void
}) {
  const { referencias } = useReferencias()
  const [draft, setDraft, limpiarDraft] = useDraftState(`approban_borrador_plan_item_${planId}`, {
    referencia: '',
    palletsPlan: 0,
  })
  const { referencia, palletsPlan } = draft
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const catalogo = referencias.find((r) => r.marca === referencia.trim().toUpperCase())
  const cajasCalculadas = catalogo ? Math.round(palletsPlan * catalogo.cajas_pallet) : null
  const cajas20kgCalculadas = catalogo ? cajas20kgDe(palletsPlan, catalogo) : null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const marca = referencia.trim().toUpperCase()
    const ref = referencias.find((r) => r.marca === marca)
    if (!ref) {
      setError(`"${referencia}" no es una referencia del catálogo.`)
      return
    }
    if (existentes.has(marca)) {
      setError(`"${marca}" ya está en el plan.`)
      return
    }

    setSaving(true)
    const { error: insertError } = await supabase.from('plan_items').insert({
      plan_id: planId,
      referencia: marca,
      pallets_plan: palletsPlan,
      cajas_plan: Math.round(palletsPlan * ref.cajas_pallet),
      cajas_20kg_plan: cajas20kgDe(palletsPlan, ref),
    })
    setSaving(false)

    if (insertError) {
      setError(insertError.message)
      return
    }
    limpiarDraft()
    onAdded()
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
      <SectionHeading>Agregar referencia al plan</SectionHeading>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Referencia">
          <input
            type="text"
            required
            list="referencias-catalogo-plan"
            autoComplete="off"
            value={referencia}
            onChange={(e) => setDraft((prev) => ({ ...prev, referencia: e.target.value }))}
            className="w-56 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
            placeholder="Escribe o elige una referencia"
          />
        </Field>
        <Field label="Pallets meta">
          <input
            type="number"
            required
            min={0}
            step="0.1"
            value={palletsPlan || ''}
            onChange={(e) => setDraft((prev) => ({ ...prev, palletsPlan: Number(e.target.value) }))}
            className="w-28 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </Field>
        <Field label="Cajas meta (calculado)">
          <input
            type="text"
            disabled
            value={cajasCalculadas ?? '—'}
            className="w-28 rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-500"
          />
        </Field>
        <Field label="Cajas 20kg meta (calculado)">
          <input
            type="text"
            disabled
            value={cajas20kgCalculadas !== null ? cajas20kgCalculadas.toFixed(2) : '—'}
            className="w-28 rounded-lg border border-gray-200 bg-gray-100 px-3 py-2 text-sm text-gray-500"
          />
        </Field>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
        >
          Agregar
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <datalist id="referencias-catalogo-plan">
        {referencias.map((r) => (
          <option key={r.marca} value={r.marca} />
        ))}
      </datalist>
    </form>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  )
}
