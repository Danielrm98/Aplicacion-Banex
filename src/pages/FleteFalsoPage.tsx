import { useEffect, useMemo, useState } from 'react'
import { useFincas } from '../lib/useFincas'
import { useProducciones } from '../lib/useProducciones'
import { useReferencias } from '../lib/useReferencias'
import { obtenerTransporteEntreFechas } from '../lib/useTransporteDia'
import { obtenerPlanesDiaEntreFechas } from '../lib/usePlanesDia'
import { fincasEquivalentes, esFincaUnificadaVieja } from '../lib/fincasUnificadas'
import { posicionFinca } from '../lib/ordenFincas'
import { getIsoWeek, anioDeSemana, fechaDeSemanaIso } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import type { TransporteUnidad } from '../types/transporteUnidad'
import type { PlanDia } from '../types/planDia'

const SEMANAS = Array.from({ length: 53 }, (_, i) => i + 1)
const DIAS_LABEL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

interface FilaFleteFalso {
  finca: string
  fecha: string
  diaLabel: string
  planPallets: number
  transportePallets: number
  palletsProducidos: number
  difPallets: number
  fleteFalso: number | null
}

export default function FleteFalsoPage() {
  const { fincas } = useFincas()
  const { referencias } = useReferencias()
  const [semana, setSemana] = useState<number>(() => getIsoWeek(fechaLocalHoy()))
  const [anio, setAnio] = useState<number>(() => new Date().getFullYear())

  const fincasOrdenadas = useMemo(
    () =>
      fincas
        .filter((f) => !esFincaUnificadaVieja(f.nombre))
        .sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincas],
  )

  const fechas = useMemo(() => Array.from({ length: 6 }, (_, i) => fechaDeSemanaIso(anio, semana, i)), [anio, semana])
  const desde = fechas[0]
  const hasta = fechas[fechas.length - 1]

  const { registros, loading: loadingProduccion } = useProducciones({ semana })
  const registrosSemana = useMemo(() => registros.filter((r) => anioDeSemana(r.fecha, r.semana) === anio), [registros, anio])

  // transporte_unidades y planes_dia no tienen variante "por semana" como
  // producción, así que se traen aparte para el rango lunes-sábado elegido
  // (sin caché: es una pantalla puntual de administrador, no el flujo
  // offline-first de captura en campo).
  const [transporte, setTransporte] = useState<TransporteUnidad[]>([])
  const [planesDia, setPlanesDia] = useState<PlanDia[]>([])
  const [cargandoRango, setCargandoRango] = useState(true)
  const [errorRango, setErrorRango] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false
    setCargandoRango(true)
    setErrorRango(null)
    Promise.all([obtenerTransporteEntreFechas(desde, hasta), obtenerPlanesDiaEntreFechas(desde, hasta)])
      .then(([t, p]) => {
        if (cancelado) return
        setTransporte(t)
        setPlanesDia(p)
      })
      .catch((err) => {
        if (cancelado) return
        setErrorRango(err instanceof Error ? err.message : 'No se pudo cargar Transporte o Plan diario.')
      })
      .finally(() => {
        if (!cancelado) setCargandoRango(false)
      })
    return () => {
      cancelado = true
    }
  }, [desde, hasta])

  const cajasPalletPorReferencia = useMemo(() => {
    const mapa = new Map<string, number>()
    for (const r of referencias) mapa.set(r.marca, r.cajas_pallet)
    return mapa
  }, [referencias])

  // Una fila por finca/día, solo para las fincas que tienen transporte
  // programado ese día (son los cupos con los que hay algo que comparar).
  const filas: FilaFleteFalso[] = useMemo(() => {
    const resultado: FilaFleteFalso[] = []
    fechas.forEach((fecha, i) => {
      for (const finca of fincasOrdenadas) {
        const equivalentes = fincasEquivalentes(finca.nombre)
        const transporteFinca = transporte.filter((t) => t.fecha === fecha && equivalentes.includes(t.finca))
        if (transporteFinca.length === 0) continue
        const transportePallets = transporteFinca.reduce((s, t) => s + (t.cantidad_pallets ?? 0), 0)

        const planesFinca = planesDia.filter((p) => p.fecha === fecha && equivalentes.includes(p.finca))
        const planPallets = planesFinca.reduce((s, p) => s + p.items.reduce((si, it) => si + it.pallets_plan, 0), 0)

        const itemsProduccion = registrosSemana
          .filter((r) => r.fecha === fecha && equivalentes.includes(r.finca))
          .flatMap((r) => r.items)

        const cajasPorReferencia = new Map<string, number>()
        for (const it of itemsProduccion) {
          cajasPorReferencia.set(it.referencia, (cajasPorReferencia.get(it.referencia) ?? 0) + it.cajas_20kg)
        }

        // Pallets producidos = cajas reales ÷ cajas por pallet, sumado por
        // cada referencia que se cortó ese día; de paso se arma un
        // promedio ponderado de cajas-por-pallet (por cajas, o por el plan
        // si todavía no hay producción) para poder convertir la diferencia
        // en pallets a diferencia en cajas ("Flete falso") más abajo.
        let palletsProducidos = 0
        let peso = 0
        let sumaPonderada = 0
        for (const [referencia, cajas] of cajasPorReferencia) {
          const cajasPallet = cajasPalletPorReferencia.get(referencia)
          if (!cajasPallet) continue
          palletsProducidos += cajas / cajasPallet
          peso += cajas
          sumaPonderada += cajas * cajasPallet
        }
        if (peso === 0) {
          for (const p of planesFinca) {
            for (const it of p.items) {
              const cajasPallet = cajasPalletPorReferencia.get(it.referencia)
              if (!cajasPallet) continue
              peso += it.pallets_plan
              sumaPonderada += it.pallets_plan * cajasPallet
            }
          }
        }

        const cajasPalletRepresentativo = peso > 0 ? sumaPonderada / peso : null
        const difPallets = palletsProducidos - transportePallets
        const fleteFalso = cajasPalletRepresentativo !== null ? Math.round(difPallets * cajasPalletRepresentativo) : null

        resultado.push({
          finca: finca.nombre,
          fecha,
          diaLabel: DIAS_LABEL[i],
          planPallets,
          transportePallets,
          palletsProducidos,
          difPallets,
          fleteFalso,
        })
      }
    })
    return resultado
  }, [fechas, fincasOrdenadas, transporte, planesDia, registrosSemana, cajasPalletPorReferencia])

  const cargando = loadingProduccion || cargandoRango

  function colorDif(valor: number): string {
    if (valor < -0.001) return 'text-red-600'
    if (valor > 0.001) return 'text-amber-600'
    return 'text-green-600'
  }

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Flete falso</h1>
      <p className="mb-6 text-sm text-gray-500">
        Compara, por finca y día, los pallets producidos contra los cupos programados en Transporte, para detectar
        camiones que salieron vacíos o incompletos.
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

      {errorRango && <p className="mb-4 text-sm text-red-600">{errorRango}</p>}

      {cargando ? (
        <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
      ) : filas.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500">
          Ninguna finca tiene transporte programado en la semana {semana}/{anio} todavía.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="w-full min-w-[900px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                <th className="py-1.5 px-2 font-medium">Año</th>
                <th className="py-1.5 px-2 font-medium">Semana</th>
                <th className="py-1.5 px-2 font-medium">Día</th>
                <th className="py-1.5 px-2 font-medium">Finca</th>
                <th className="py-1.5 px-2 font-medium">Plan de pallets</th>
                <th className="py-1.5 px-2 font-medium">Transporte Banasan</th>
                <th className="py-1.5 px-2 font-medium">Pallets producidos</th>
                <th className="py-1.5 px-2 font-medium">Dif. en pallets</th>
                <th className="py-1.5 px-2 font-medium">Flete falso (cajas)</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((fila) => (
                <tr key={`${fila.fecha}-${fila.finca}`} className="border-b border-gray-100">
                  <td className="py-1.5 px-2">{anio}</td>
                  <td className="py-1.5 px-2">{semana}</td>
                  <td className="py-1.5 px-2">{fila.diaLabel}</td>
                  <td className="py-1.5 px-2 font-medium text-gray-900">{fila.finca}</td>
                  <td className="py-1.5 px-2">{fila.planPallets.toLocaleString('es')}</td>
                  <td className="py-1.5 px-2">{fila.transportePallets.toLocaleString('es')}</td>
                  <td className="py-1.5 px-2">{fila.palletsProducidos.toLocaleString('es', { maximumFractionDigits: 2 })}</td>
                  <td className={`py-1.5 px-2 font-medium ${colorDif(fila.difPallets)}`}>{Math.round(fila.difPallets)}</td>
                  <td
                    className={`py-1.5 px-2 font-medium ${fila.fleteFalso === null ? 'text-gray-400' : colorDif(fila.fleteFalso)}`}
                  >
                    {fila.fleteFalso === null ? '—' : fila.fleteFalso}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
