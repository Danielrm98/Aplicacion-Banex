import { useMemo, useState } from 'react'
import { useFincas } from '../lib/useFincas'
import { useProducciones } from '../lib/useProducciones'
import { usePlanCajas20kgPorSemana, sumarRangoPlanCajas20kg } from '../lib/usePlanCajas20kgPorSemana'
import { useCierresSemana } from '../lib/useCierresSemana'
import { fincasEquivalentes, esFincaUnificadaVieja } from '../lib/fincasUnificadas'
import { posicionFinca } from '../lib/ordenFincas'
import { getIsoWeek, anioDeSemana, fechaDeSemanaIso, semanaAnterior } from '../lib/isoWeek'
import { resumenPorRegistro, ratioMermaPorFinca, type ResumenRegistro, type PuntoRatioMermaFinca } from '../lib/aggregations'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { compartirOdescargarArchivo } from '../lib/compartirArchivo'
import {
  generarImagenCumplimientoCajas,
  generarImagenComparativoRatioMerma,
  type DatosCumplimientoCajas,
  type DatosComparativoRatioMerma,
  type FilaRatioMerma,
} from '../lib/cumplimientoSemanalImagen'

const SEMANAS = Array.from({ length: 53 }, (_, i) => i + 1)
const SIN_EMPRESA = 'Sin empresa asignada'
const DIAS_LABEL = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

function sinDatos(valor: PuntoRatioMermaFinca | undefined): { ratio: number | null; merma: number | null } {
  return { ratio: valor?.ratio ?? null, merma: valor?.merma ?? null }
}

/** Ratio/merma combinados de un grupo de fincas: re-etiqueta cada
 * ResumenRegistro con una clave común y reutiliza ratioMermaPorFinca (que
 * ya agrupa por ese campo) en vez de escribir una función de suma aparte. */
function ratioMermaCombinado(resumenes: ResumenRegistro[], fincasDelGrupo: string[], clave: string) {
  const relabel = resumenes.filter((r) => fincasDelGrupo.includes(r.finca)).map((r) => ({ ...r, finca: clave }))
  return sinDatos(ratioMermaPorFinca(relabel)[0])
}

function mejorQue(valor: number | null, otro: number | null, mayorEsMejor: boolean): 'mejor' | 'peor' | null {
  if (valor === null || otro === null || valor === otro) return null
  const esMejor = mayorEsMejor ? valor > otro : valor < otro
  return esMejor ? 'mejor' : 'peor'
}

function colorComparacion(resultado: 'mejor' | 'peor' | null): string {
  if (resultado === 'mejor') return 'text-green-600'
  if (resultado === 'peor') return 'text-red-600'
  return 'text-gray-700'
}

export default function CumplimientoSemanalTab() {
  const { fincas } = useFincas()
  const [semana, setSemana] = useState<number>(() => getIsoWeek(fechaLocalHoy()))
  const [anio, setAnio] = useState<number>(() => new Date().getFullYear())

  const fincasOrdenadas = useMemo(
    () =>
      fincas
        .filter((f) => !esFincaUnificadaVieja(f.nombre))
        .sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincas],
  )

  const { resumen: planResumen } = usePlanCajas20kgPorSemana()
  const { registros: registrosActuales, loading: loadingActual } = useProducciones({ semana })
  const semAnterior = semanaAnterior(anio, semana)
  const { registros: registrosAnteriores, loading: loadingAnterior } = useProducciones({ semana: semAnterior.semana })
  const { estaFinalizado, marcarFinalizado } = useCierresSemana()
  const [guardando, setGuardando] = useState<string | null>(null)

  const registrosSemana = useMemo(
    () => registrosActuales.filter((r) => anioDeSemana(r.fecha, r.semana) === anio),
    [registrosActuales, anio],
  )
  const registrosSemanaAnterior = useMemo(
    () => registrosAnteriores.filter((r) => anioDeSemana(r.fecha, r.semana) === semAnterior.anio),
    [registrosAnteriores, semAnterior.anio],
  )

  // Tabla 1: plan de cajas 20kg vs lo cortado cada día de la semana.
  // El domingo normalmente no se corta, pero cuando sí se registra, el
  // equipo ya lo anota con el número de ESTA semana (la que empieza el
  // lunes siguiente) en vez de la semana ISO a la que pertenece ese
  // domingo por calendario — por eso se busca aparte, con la fecha del día
  // anterior al lunes de esta semana, y se muestra primero si alguna finca
  // tiene algo ahí.
  const fechaDomingoAnterior = fechaDeSemanaIso(anio, semana, -1)
  const fechasLunesASabado = useMemo(() => Array.from({ length: 6 }, (_, i) => fechaDeSemanaIso(anio, semana, i)), [anio, semana])

  const filasBase = useMemo(() => {
    return fincasOrdenadas.map((finca) => {
      const equivalentes = fincasEquivalentes(finca.nombre)
      const registrosFinca = registrosSemana.filter((r) => equivalentes.includes(r.finca))
      const cajasDe = (fecha: string) =>
        registrosFinca
          .filter((r) => r.fecha === fecha)
          .reduce((suma, r) => suma + r.items.reduce((s, it) => s + it.cajas_20kg, 0), 0)
      const cajasDomingo = cajasDe(fechaDomingoAnterior)
      const diasLunesASabado = fechasLunesASabado.map(cajasDe)
      return { finca: finca.nombre, cajasDomingo, diasLunesASabado }
    })
  }, [fincasOrdenadas, registrosSemana, fechaDomingoAnterior, fechasLunesASabado])

  const hayDomingo = filasBase.some((f) => f.cajasDomingo > 0)
  const diasLabels = hayDomingo ? ['Domingo', ...DIAS_LABEL] : DIAS_LABEL

  const filasCumplimiento = useMemo(() => {
    return filasBase.map(({ finca, cajasDomingo, diasLunesASabado }) => {
      const dias = hayDomingo ? [cajasDomingo, ...diasLunesASabado] : diasLunesASabado
      const total = dias.reduce((s, v) => s + v, 0)
      const estimadas = sumarRangoPlanCajas20kg(planResumen?.porSemana, anio, semana, semana, finca).cajas20kgPlan
      const cumplimiento = estimadas > 0 ? (total / estimadas) * 100 : null
      return {
        finca,
        estimadas,
        dias,
        total,
        cumplimiento,
        faltante: estimadas - total,
        finalizado: estaFinalizado(anio, semana, finca),
      }
    })
  }, [filasBase, hayDomingo, planResumen, anio, semana, estaFinalizado])

  const totalEstimadas = filasCumplimiento.reduce((s, f) => s + f.estimadas, 0)
  const totalDias = diasLabels.map((_, i) => filasCumplimiento.reduce((s, f) => s + f.dias[i], 0))
  const totalGeneral = filasCumplimiento.reduce((s, f) => s + f.total, 0)
  const pctTotal = totalEstimadas > 0 ? (totalGeneral / totalEstimadas) * 100 : null

  // Tabla 2: comparativo de ratio y merma semana anterior vs actual.
  const resumenActual = useMemo(() => resumenPorRegistro(registrosSemana), [registrosSemana])
  const resumenAnterior = useMemo(() => resumenPorRegistro(registrosSemanaAnterior), [registrosSemanaAnterior])

  const ratioMermaActualPorFinca = useMemo(
    () => new Map(ratioMermaPorFinca(resumenActual).map((p) => [p.finca, p])),
    [resumenActual],
  )
  const ratioMermaAnteriorPorFinca = useMemo(
    () => new Map(ratioMermaPorFinca(resumenAnterior).map((p) => [p.finca, p])),
    [resumenAnterior],
  )

  const gruposEmpresa = useMemo(() => {
    const mapa = new Map<string, string[]>()
    for (const f of fincasOrdenadas) {
      const empresa = f.empresa || SIN_EMPRESA
      if (!mapa.has(empresa)) mapa.set(empresa, [])
      mapa.get(empresa)!.push(f.nombre)
    }
    return Array.from(mapa.entries())
  }, [fincasOrdenadas])

  const filasRatioMerma: FilaRatioMerma[] = useMemo(() => {
    const filas: FilaRatioMerma[] = []
    for (const [empresa, fincasGrupo] of gruposEmpresa) {
      for (const nombreFinca of fincasGrupo) {
        const actual = sinDatos(ratioMermaActualPorFinca.get(nombreFinca))
        const anterior = sinDatos(ratioMermaAnteriorPorFinca.get(nombreFinca))
        filas.push({
          etiqueta: nombreFinca,
          esGrupo: false,
          ratioActual: actual.ratio,
          ratioAnterior: anterior.ratio,
          mermaActual: actual.merma,
          mermaAnterior: anterior.merma,
        })
      }
      const actualGrupo = ratioMermaCombinado(resumenActual, fincasGrupo, 'GRUPO')
      const anteriorGrupo = ratioMermaCombinado(resumenAnterior, fincasGrupo, 'GRUPO')
      filas.push({
        etiqueta: empresa,
        esGrupo: true,
        ratioActual: actualGrupo.ratio,
        ratioAnterior: anteriorGrupo.ratio,
        mermaActual: actualGrupo.merma,
        mermaAnterior: anteriorGrupo.merma,
      })
    }
    const todasLasFincas = fincasOrdenadas.map((f) => f.nombre)
    const totalActual = ratioMermaCombinado(resumenActual, todasLasFincas, 'TOTALES')
    const totalAnterior = ratioMermaCombinado(resumenAnterior, todasLasFincas, 'TOTALES')
    filas.push({
      etiqueta: 'TOTALES',
      esGrupo: true,
      ratioActual: totalActual.ratio,
      ratioAnterior: totalAnterior.ratio,
      mermaActual: totalActual.merma,
      mermaAnterior: totalAnterior.merma,
    })
    return filas
  }, [gruposEmpresa, ratioMermaActualPorFinca, ratioMermaAnteriorPorFinca, resumenActual, resumenAnterior, fincasOrdenadas])

  async function toggleFinalizado(finca: string) {
    setGuardando(finca)
    try {
      await marcarFinalizado(anio, semana, finca, !estaFinalizado(anio, semana, finca))
    } catch (err) {
      alert(`No se pudo guardar: ${err instanceof Error ? err.message : 'error desconocido'}`)
    } finally {
      setGuardando(null)
    }
  }

  async function compartirTabla1() {
    const datos: DatosCumplimientoCajas = {
      semana,
      anio,
      diasLabels,
      filas: filasCumplimiento,
      totalEstimadas,
      totalDias,
      totalGeneral,
    }
    const file = await generarImagenCumplimientoCajas(datos)
    await compartirOdescargarArchivo(file, { titulo: `Cumplimiento semana ${semana}/${anio}` })
  }

  async function compartirTabla2() {
    const datos: DatosComparativoRatioMerma = {
      semanaAnterior: semAnterior.semana,
      semanaActual: semana,
      filas: filasRatioMerma,
    }
    const file = await generarImagenComparativoRatioMerma(datos)
    await compartirOdescargarArchivo(file, { titulo: `Comparativo ratio y merma - semana ${semana}` })
  }

  const cargando = loadingActual || loadingAnterior

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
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
        <p className="text-xs text-gray-500">Semana anterior usada en el comparativo: {semAnterior.semana}/{semAnterior.anio}</p>
      </div>

      {cargando && <p className="text-sm text-gray-500">Cargando...</p>}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-banex-800">
            Cumplimiento de cajas 20kg por finca — Semana {semana}/{anio}
          </h2>
          <button
            onClick={compartirTabla1}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
          >
            Compartir imagen
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                <th className="py-1.5 px-2 font-medium">Finca</th>
                <th className="py-1.5 px-2 font-medium">Cajas 20kg est.</th>
                {diasLabels.map((d) => (
                  <th key={d} className="py-1.5 px-2 font-medium">
                    {d}
                  </th>
                ))}
                <th className="py-1.5 px-2 font-medium">Total</th>
                <th className="py-1.5 px-2 font-medium">% cumpl.</th>
                <th className="py-1.5 px-2 font-medium">Faltante/exceso</th>
                <th className="py-1.5 px-2 font-medium">¿Finalizó semana?</th>
              </tr>
            </thead>
            <tbody>
              {filasCumplimiento.map((fila) => {
                const cumplido = fila.cumplimiento !== null && fila.cumplimiento >= 99
                return (
                  <tr key={fila.finca} className="border-b border-gray-100">
                    <td className="py-1.5 px-2 font-medium text-gray-900">{fila.finca}</td>
                    <td className="py-1.5 px-2">{fila.estimadas.toLocaleString('es', { maximumFractionDigits: 0 })}</td>
                    {fila.dias.map((v, i) => (
                      <td key={i} className="py-1.5 px-2">
                        {v > 0 ? v.toLocaleString('es', { maximumFractionDigits: 0 }) : ''}
                      </td>
                    ))}
                    <td className="py-1.5 px-2 font-semibold">{fila.total.toLocaleString('es', { maximumFractionDigits: 0 })}</td>
                    <td className="py-1.5 px-2">
                      {fila.cumplimiento === null ? (
                        <span className="text-gray-400">—</span>
                      ) : (
                        <span
                          className={`rounded px-2 py-0.5 font-semibold text-white ${cumplido ? 'bg-green-600' : 'bg-red-600'}`}
                        >
                          {fila.cumplimiento.toFixed(0)}%
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 px-2">
                      {fila.faltante > 0
                        ? `-${fila.faltante.toLocaleString('es', { maximumFractionDigits: 0 })}`
                        : `+${(-fila.faltante).toLocaleString('es', { maximumFractionDigits: 0 })}`}
                    </td>
                    <td className="py-1.5 px-2">
                      <button
                        onClick={() => toggleFinalizado(fila.finca)}
                        disabled={guardando === fila.finca}
                        className={`rounded-md border px-2 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
                          fila.finalizado
                            ? 'border-green-200 bg-green-50 text-green-700 hover:bg-green-100'
                            : 'border-gray-200 bg-gray-50 text-gray-600 hover:bg-gray-100'
                        }`}
                      >
                        {fila.finalizado ? 'SI' : 'NO'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-banex-100 bg-banex-50/50 font-semibold text-banex-800">
                <td className="py-1.5 px-2">Total</td>
                <td className="py-1.5 px-2">{totalEstimadas.toLocaleString('es', { maximumFractionDigits: 0 })}</td>
                {totalDias.map((v, i) => (
                  <td key={i} className="py-1.5 px-2">
                    {v.toLocaleString('es', { maximumFractionDigits: 0 })}
                  </td>
                ))}
                <td className="py-1.5 px-2">{totalGeneral.toLocaleString('es', { maximumFractionDigits: 0 })}</td>
                <td className="py-1.5 px-2">
                  {pctTotal === null ? (
                    '—'
                  ) : (
                    <span className={`rounded px-2 py-0.5 text-white ${pctTotal >= 99 ? 'bg-green-600' : 'bg-red-600'}`}>
                      {pctTotal.toFixed(0)}%
                    </span>
                  )}
                </td>
                <td className="py-1.5 px-2">
                  {totalEstimadas - totalGeneral > 0
                    ? `-${(totalEstimadas - totalGeneral).toLocaleString('es', { maximumFractionDigits: 0 })}`
                    : `+${(totalGeneral - totalEstimadas).toLocaleString('es', { maximumFractionDigits: 0 })}`}
                </td>
                <td className="py-1.5 px-2">—</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-banex-800">
            Comparativo de ratio y merma — Semana {semAnterior.semana} vs {semana}
          </h2>
          <button
            onClick={compartirTabla2}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
          >
            Compartir imagen
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <SubtablaRatioMerma
            titulo="Ratio"
            filas={filasRatioMerma}
            etiquetaAnterior={`Sem ${semAnterior.semana}`}
            etiquetaActual={`Sem ${semana}`}
            valorDe={(f) => ({ anterior: f.ratioAnterior, actual: f.ratioActual })}
            mayorEsMejor
            porcentaje={false}
          />
          <SubtablaRatioMerma
            titulo="Merma"
            filas={filasRatioMerma}
            etiquetaAnterior={`Sem ${semAnterior.semana}`}
            etiquetaActual={`Sem ${semana}`}
            valorDe={(f) => ({ anterior: f.mermaAnterior, actual: f.mermaActual })}
            mayorEsMejor={false}
            porcentaje
          />
        </div>
      </div>
    </div>
  )
}

function SubtablaRatioMerma({
  titulo,
  filas,
  etiquetaAnterior,
  etiquetaActual,
  valorDe,
  mayorEsMejor,
  porcentaje,
}: {
  titulo: string
  filas: FilaRatioMerma[]
  etiquetaAnterior: string
  etiquetaActual: string
  valorDe: (f: FilaRatioMerma) => { anterior: number | null; actual: number | null }
  mayorEsMejor: boolean
  porcentaje: boolean
}) {
  const formato = (v: number | null) => (v === null ? '—' : porcentaje ? `${v.toFixed(2)}%` : v.toFixed(2))
  return (
    <div className="overflow-x-auto">
      <h3 className="mb-2 text-xs font-semibold text-gray-600">Comparativo de {titulo.toLowerCase()} semana anterior vs actual</h3>
      <table className="w-full min-w-[320px] border-collapse text-xs">
        <thead>
          <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
            <th className="py-1.5 px-2 font-medium">Finca</th>
            <th className="py-1.5 px-2 font-medium">
              {titulo} {etiquetaAnterior}
            </th>
            <th className="py-1.5 px-2 font-medium">
              {titulo} {etiquetaActual}
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => {
            const { anterior, actual } = valorDe(fila)
            const resultadoAnterior = mejorQue(anterior, actual, mayorEsMejor)
            const resultadoActual = mejorQue(actual, anterior, mayorEsMejor)
            return (
              <tr key={fila.etiqueta} className={`border-b border-gray-100 ${fila.esGrupo ? 'bg-banex-50/60 font-semibold' : ''}`}>
                <td className="py-1.5 px-2 text-gray-900">{fila.etiqueta}</td>
                <td className={`py-1.5 px-2 ${colorComparacion(resultadoAnterior)}`}>{formato(anterior)}</td>
                <td className={`py-1.5 px-2 ${colorComparacion(resultadoActual)}`}>{formato(actual)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
