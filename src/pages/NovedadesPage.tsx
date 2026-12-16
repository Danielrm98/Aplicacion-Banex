import { useMemo, useState } from 'react'
import { useFincas } from '../lib/useFincas'
import { useResumenGeneral, sumarRangoSemanas } from '../lib/useResumenGeneral'
import { usePlanCajas20kgPorSemana, sumarRangoPlanCajas20kg } from '../lib/usePlanCajas20kgPorSemana'
import { useRechazosSemana, sumarRangoRechazos } from '../lib/useRechazosSemana'
import { fincasEquivalentes, esFincaUnificadaVieja } from '../lib/fincasUnificadas'
import { posicionFinca } from '../lib/ordenFincas'
import { getIsoWeek } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { detectarNovedad, type Novedad } from '../lib/detectorNovedades'
import { CAJA_20KG_KG } from '../types/produccion'

const SEMANAS = Array.from({ length: 53 }, (_, i) => i + 1)
const CLAVE_SEMANA = (anio: number, semana: number) => anio * 100 + semana

interface NovedadFinca extends Novedad {
  finca: string
}

export default function NovedadesPage() {
  const { fincas } = useFincas()
  const [semana, setSemana] = useState<number>(() => getIsoWeek(fechaLocalHoy()))
  const [anio, setAnio] = useState<number>(() => new Date().getFullYear())

  const { resumen, loading: loadingResumen } = useResumenGeneral()
  const { resumen: planResumen, loading: loadingPlan } = usePlanCajas20kgPorSemana()
  const { filas: rechazos, loading: loadingRechazos } = useRechazosSemana()

  const fincasOrdenadas = useMemo(
    () =>
      fincas
        .filter((f) => !esFincaUnificadaVieja(f.nombre))
        .sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincas],
  )

  // Las semanas que de verdad tuvo cada finca (con algo registrado), en
  // orden cronológico — es el "calendario" sobre el que se arma el
  // histórico de cada métrica, independiente de si esa semana tiene plan
  // o rechazo cargado.
  const semanasPorFinca = useMemo(() => {
    const mapa = new Map<string, { anio: number; semana: number }[]>()
    for (const finca of fincasOrdenadas) {
      const equivalentes = fincasEquivalentes(finca.nombre)
      const vistas = new Set<number>()
      const semanas: { anio: number; semana: number }[] = []
      for (const s of resumen?.porSemana ?? []) {
        if (!equivalentes.includes(s.finca)) continue
        const clave = CLAVE_SEMANA(s.anio, s.semana)
        if (vistas.has(clave)) continue
        vistas.add(clave)
        semanas.push({ anio: s.anio, semana: s.semana })
      }
      semanas.sort((a, b) => CLAVE_SEMANA(a.anio, a.semana) - CLAVE_SEMANA(b.anio, b.semana))
      mapa.set(finca.nombre, semanas)
    }
    return mapa
  }, [resumen, fincasOrdenadas])

  const novedades: NovedadFinca[] = useMemo(() => {
    if (!resumen) return []
    const claveEvaluada = CLAVE_SEMANA(anio, semana)
    const resultado: NovedadFinca[] = []

    const metricas: {
      nombre: string
      formato: (n: number) => string
      valorDeSemana: (finca: string, a: number, s: number) => number | null
    }[] = [
      {
        nombre: 'Racimos cosechados',
        formato: (n) => n.toLocaleString('es', { maximumFractionDigits: 0 }),
        valorDeSemana: (finca, a, s) => {
          const r = sumarRangoSemanas(resumen.porSemana, a, s, s, finca)
          return r.racimosTotal > 0 ? r.racimosTotal : null
        },
      },
      {
        nombre: 'Ratio',
        formato: (n) => n.toFixed(2),
        valorDeSemana: (finca, a, s) => {
          const r = sumarRangoSemanas(resumen.porSemana, a, s, s, finca)
          return r.racimosTotal > 0 ? r.cajas20kg / r.racimosTotal : null
        },
      },
      {
        nombre: 'Merma',
        formato: (n) => `${n.toFixed(2)}%`,
        valorDeSemana: (finca, a, s) => {
          const r = sumarRangoSemanas(resumen.porSemana, a, s, s, finca)
          const kilosMerma = r.kilosCanastillas + r.kilosFrutaNoVendida
          const kilosCajas20kg = r.cajas20kg * CAJA_20KG_KG
          const denom = kilosCajas20kg + kilosMerma
          return denom > 0 ? (kilosMerma / denom) * 100 : null
        },
      },
      {
        nombre: 'Cumplimiento plan semanal',
        formato: (n) => `${n.toFixed(0)}%`,
        valorDeSemana: (finca, a, s) => {
          const plan = sumarRangoPlanCajas20kg(planResumen?.porSemana, a, s, s, finca).cajas20kgPlan
          if (plan <= 0) return null
          const real = sumarRangoSemanas(resumen.porSemana, a, s, s, finca).cajas20kg
          return (real / plan) * 100
        },
      },
      {
        nombre: 'Rechazo por calidad',
        formato: (n) => `${n.toFixed(2)}%`,
        valorDeSemana: (finca, a, s) => {
          const cajasCajaACaja = sumarRangoSemanas(resumen.porSemana, a, s, s, finca).cajasCajaACaja
          if (cajasCajaACaja <= 0) return null
          const rechazo = sumarRangoRechazos(rechazos, a, s, s, finca).cajasRechazadasCalidad
          return (rechazo / cajasCajaACaja) * 100
        },
      },
      {
        nombre: 'Rechazo por manejo',
        formato: (n) => `${n.toFixed(2)}%`,
        valorDeSemana: (finca, a, s) => {
          const cajasCajaACaja = sumarRangoSemanas(resumen.porSemana, a, s, s, finca).cajasCajaACaja
          if (cajasCajaACaja <= 0) return null
          const rechazo = sumarRangoRechazos(rechazos, a, s, s, finca).cajasRechazadasManejo
          return (rechazo / cajasCajaACaja) * 100
        },
      },
    ]

    for (const finca of fincasOrdenadas) {
      const semanasFinca = semanasPorFinca.get(finca.nombre) ?? []
      const anteriores = semanasFinca.filter((sm) => CLAVE_SEMANA(sm.anio, sm.semana) < claveEvaluada)

      for (const metrica of metricas) {
        const valorActual = metrica.valorDeSemana(finca.nombre, anio, semana)
        if (valorActual === null) continue

        const historico = anteriores
          .map((sm) => metrica.valorDeSemana(finca.nombre, sm.anio, sm.semana))
          .filter((v): v is number => v !== null)

        const novedad = detectarNovedad(metrica.nombre, valorActual, historico, metrica.formato)
        if (novedad) resultado.push({ ...novedad, finca: finca.nombre })
      }
    }

    return resultado
  }, [resumen, planResumen, rechazos, fincasOrdenadas, semanasPorFinca, anio, semana])

  const novedadesPorFinca = useMemo(() => {
    const mapa = new Map<string, NovedadFinca[]>()
    for (const n of novedades) {
      if (!mapa.has(n.finca)) mapa.set(n.finca, [])
      mapa.get(n.finca)!.push(n)
    }
    return fincasOrdenadas.map((f) => ({ finca: f.nombre, novedades: mapa.get(f.nombre) ?? [] })).filter((g) => g.novedades.length > 0)
  }, [novedades, fincasOrdenadas])

  const cargando = loadingResumen || loadingPlan || loadingRechazos

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Reporte de novedades</h1>
      <p className="mb-6 text-sm text-gray-500">
        Datos de cada finca que salieron muy altos o muy bajos frente a lo que esa misma finca viene mostrando en sus
        semanas recientes — para revisarlos y corregirlos en el acto.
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
      </div>

      {cargando ? (
        <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
      ) : novedadesPorFinca.length === 0 ? (
        <div className="rounded-xl border border-green-200 bg-green-50 p-6 text-center">
          <p className="text-sm font-medium text-green-800">
            Sin novedades en la semana {semana}/{anio} — todo dentro de lo normal para cada finca.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-gray-500">
            {novedades.length} novedad{novedades.length === 1 ? '' : 'es'} en {novedadesPorFinca.length} finca
            {novedadesPorFinca.length === 1 ? '' : 's'}.
          </p>
          {novedadesPorFinca.map(({ finca, novedades: novedadesFinca }) => (
            <div key={finca} className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
              <h2 className="mb-2 text-sm font-semibold text-banex-800">{finca}</h2>
              <ul className="flex flex-col gap-2">
                {novedadesFinca.map((n, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
                  >
                    🚩 {n.mensaje}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
