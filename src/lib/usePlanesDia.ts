import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { conCacheLocal, leerCacheLocal } from './consultaConCache'
import type { PlanDia } from '../types/planDia'

function claveCache(fecha: string): string {
  return `approban_cache_planes_dia_${fecha}`
}

/** Todos los planes diarios (con sus items) de una fecha, de todas las
 * fincas — es admin-only (RLS), así que no hace falta filtrar por finca
 * acá; quien lo use agrupa/filtra `planes` como lo necesite. */
export function usePlanesDia(fecha: string) {
  const [planes, setPlanes] = useState<PlanDia[]>(() => leerCacheLocal<PlanDia[]>(claveCache(fecha)) ?? [])
  const [loading, setLoading] = useState(() => leerCacheLocal<PlanDia[]>(claveCache(fecha)) === null)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    const { data, error } = await conCacheLocal<PlanDia[]>(claveCache(fecha), () =>
      supabase.from('planes_dia').select('*, items:plan_dia_items(*)').eq('fecha', fecha),
    )

    if (error) {
      setError(error)
    } else {
      setError(null)
      setPlanes(data ?? [])
    }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha])

  useEffect(() => {
    const cacheado = leerCacheLocal<PlanDia[]>(claveCache(fecha))
    if (cacheado !== null) {
      setPlanes(cacheado)
      setLoading(false)
    } else {
      setLoading(true)
    }
    refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refetch])

  return { planes, loading, error, refetch }
}

/** Trae de una sola vez los planes diarios (con sus items) de todas las
 * fincas entre dos fechas — sin caché ni paginación, para una pantalla que
 * necesita varios días a la vez (p. ej. una semana) en vez de un día
 * puntual como `usePlanesDia`. Mismo patrón que
 * `obtenerTransporteEntreFechas` en `useTransporteDia.ts`. */
export async function obtenerPlanesDiaEntreFechas(desde: string, hasta: string): Promise<PlanDia[]> {
  const { data, error } = await supabase
    .from('planes_dia')
    .select('*, items:plan_dia_items(*)')
    .gte('fecha', desde)
    .lte('fecha', hasta)
  if (error) throw new Error(error.message)
  return data ?? []
}
