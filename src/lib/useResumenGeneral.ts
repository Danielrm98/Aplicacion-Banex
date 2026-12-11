import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'
import { getIsoWeek, getIsoYear } from './isoWeek'
import { fechaLocalHoy } from './fechaLocal'

export interface RacimosPorEdad {
  7: number
  8: number
  9: number
  10: number
  11: number
  12: number
}

export interface ResumenGeneral {
  racimosTotal: number
  racimosPorEdad: RacimosPorEdad
  // Acumulado del año en curso, desde la semana 1 hasta la semana actual —
  // para comparar contra el presupuesto del mismo rango de semanas.
  racimosAcumuladoAnio: number
  cajas20kgAcumuladoAnio: number
}

const CLAVE_CACHE = 'approban_cache_resumen_general'
const TAMANO_PAGINA = 1000

/** Suma racimos cosechados por edad (7-12 semanas) y cajas de 20kg de
 * TODAS las producciones (todas las fincas, todo el histórico), paginado
 * con `.order('id')` como desempate estable, igual que el resto de
 * consultas sobre `producciones` que ya superan las 1000 filas por página
 * de PostgREST. De paso acumula el total del año en curso hasta la semana
 * actual, para comparar contra el presupuesto. */
async function calcular(): Promise<ResumenGeneral> {
  const hoy = fechaLocalHoy()
  const anioActual = getIsoYear(hoy)
  const semanaActual = getIsoWeek(hoy)

  const porEdad: RacimosPorEdad = { 7: 0, 8: 0, 9: 0, 10: 0, 11: 0, 12: 0 }
  let racimosAcumuladoAnio = 0
  let cajas20kgAcumuladoAnio = 0
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('producciones')
      .select(
        'fecha, semana, racimos_semana_7, racimos_semana_8, racimos_semana_9, racimos_semana_10, racimos_semana_11, racimos_semana_12, items:produccion_items(cajas_20kg)',
      )
      .order('id')
      .range(desde, desde + TAMANO_PAGINA - 1)
    if (error) throw new Error(error.message)
    for (const fila of data ?? []) {
      const racimosFila =
        (fila.racimos_semana_7 ?? 0) +
        (fila.racimos_semana_8 ?? 0) +
        (fila.racimos_semana_9 ?? 0) +
        (fila.racimos_semana_10 ?? 0) +
        (fila.racimos_semana_11 ?? 0) +
        (fila.racimos_semana_12 ?? 0)
      porEdad[7] += fila.racimos_semana_7 ?? 0
      porEdad[8] += fila.racimos_semana_8 ?? 0
      porEdad[9] += fila.racimos_semana_9 ?? 0
      porEdad[10] += fila.racimos_semana_10 ?? 0
      porEdad[11] += fila.racimos_semana_11 ?? 0
      porEdad[12] += fila.racimos_semana_12 ?? 0

      const semanaFila = fila.semana ?? getIsoWeek(fila.fecha)
      if (getIsoYear(fila.fecha) === anioActual && semanaFila <= semanaActual) {
        racimosAcumuladoAnio += racimosFila
        for (const item of fila.items ?? []) {
          cajas20kgAcumuladoAnio += item.cajas_20kg ?? 0
        }
      }
    }
    if (!data || data.length < TAMANO_PAGINA) break
    desde += TAMANO_PAGINA
  }
  const racimosTotal = porEdad[7] + porEdad[8] + porEdad[9] + porEdad[10] + porEdad[11] + porEdad[12]
  return { racimosTotal, racimosPorEdad: porEdad, racimosAcumuladoAnio, cajas20kgAcumuladoAnio }
}

/** Resumen general para la landing de Inicio. Cache-first (igual que
 * useFincas/useProducciones): muestra lo último calculado mientras llega
 * la respuesta real, y nunca deja la tarjeta en blanco solo por una
 * conexión lenta. */
export function useResumenGeneral() {
  const [resumen, setResumen] = useState<ResumenGeneral | null>(() => leerCacheLocal<ResumenGeneral>(CLAVE_CACHE))
  const [loading, setLoading] = useState(() => leerCacheLocal<ResumenGeneral>(CLAVE_CACHE) === null)

  const refetch = useCallback(async () => {
    try {
      const data = await calcular()
      setResumen(data)
      try {
        localStorage.setItem(CLAVE_CACHE, JSON.stringify(data))
      } catch {
        // localStorage lleno o no disponible: sin respaldo para la próxima
        // vez sin señal, no afecta la carga actual.
      }
    } catch {
      // Sin conexión o error de red: se queda con lo último en caché (o null).
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { resumen, loading }
}
