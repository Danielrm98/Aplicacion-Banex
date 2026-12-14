import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'
import { fincasEquivalentes } from './fincasUnificadas'

export interface PlanCajas20kgSemana {
  anio: number
  semana: number
  finca: string
  cajas20kgPlan: number
}

export interface PlanCajas20kgPorSemana {
  porSemana: PlanCajas20kgSemana[]
}

export interface RangoPlanCajas20kg {
  cajas20kgPlan: number
}

/** Suma `cajas20kgPlan` de todas las entradas de `porSemana` cuyo año sea
 * `anio` y cuya semana esté entre `desde` y `hasta` (ambas inclusive). Si
 * se pasa `finca`, solo suma esa finca; si no, suma todas (el total del
 * grupo). */
export function sumarRangoPlanCajas20kg(
  porSemana: PlanCajas20kgSemana[] | undefined,
  anio: number,
  desde: number,
  hasta: number,
  finca?: string | null,
): RangoPlanCajas20kg {
  const fincasValidas = finca ? fincasEquivalentes(finca) : null
  let cajas20kgPlan = 0
  for (const s of porSemana ?? []) {
    if (s.anio !== anio || s.semana < desde || s.semana > hasta) continue
    if (fincasValidas && !fincasValidas.includes(s.finca)) continue
    cajas20kgPlan += s.cajas20kgPlan
  }
  return { cajas20kgPlan }
}

const CLAVE_CACHE = 'approban_cache_plan_cajas_20kg_v1'
const TAMANO_PAGINA = 1000

function cacheValida(valor: PlanCajas20kgPorSemana | null): valor is PlanCajas20kgPorSemana {
  return !!valor && Array.isArray(valor.porSemana)
}

/** Total de cajas de 20kg programadas en el Plan general (planes_semana +
 * plan_items.cajas_20kg_plan), agrupado por finca+año+semana — para
 * comparar en Inicio lo realmente producido contra esta meta ("Cumplimiento
 * plan semanal"). Paginado con `.order('id')` igual que el resto de
 * consultas que pueden superar las 1000 filas por página de PostgREST. */
async function calcular(): Promise<PlanCajas20kgPorSemana> {
  const porSemana = new Map<string, PlanCajas20kgSemana>()
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('planes_semana')
      .select('anio, semana, finca, items:plan_items(cajas_20kg_plan)')
      .order('id')
      .range(desde, desde + TAMANO_PAGINA - 1)
    if (error) throw new Error(error.message)
    for (const fila of data ?? []) {
      const clave = `${fila.finca}-${fila.anio}-${fila.semana}`
      const acumulado = porSemana.get(clave) ?? { anio: fila.anio, semana: fila.semana, finca: fila.finca, cajas20kgPlan: 0 }
      for (const item of fila.items ?? []) {
        acumulado.cajas20kgPlan += item.cajas_20kg_plan ?? 0
      }
      porSemana.set(clave, acumulado)
    }
    if (!data || data.length < TAMANO_PAGINA) break
    desde += TAMANO_PAGINA
  }
  return { porSemana: [...porSemana.values()] }
}

/** Cache-first (igual que useResumenGeneral): muestra lo último calculado
 * mientras llega la respuesta real. */
export function usePlanCajas20kgPorSemana() {
  const [resumen, setResumen] = useState<PlanCajas20kgPorSemana | null>(() => {
    const cache = leerCacheLocal<PlanCajas20kgPorSemana>(CLAVE_CACHE)
    return cacheValida(cache) ? cache : null
  })
  const [loading, setLoading] = useState(() => !cacheValida(leerCacheLocal<PlanCajas20kgPorSemana>(CLAVE_CACHE)))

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
