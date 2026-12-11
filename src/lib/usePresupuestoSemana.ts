import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'

export interface PresupuestoSemana {
  anio: number
  semana: number
  racimos_presupuestados: number | null
  cajas_20kg_presupuestadas: number | null
  cajas_ha_presupuestadas: number | null
}

const CLAVE_CACHE = 'approban_cache_presupuesto_semana'

/** Presupuesto semanal del grupo (racimos y cajas de 20kg), importado desde
 * Catálogo → Presupuesto. Es una tabla chica (una fila por semana del año),
 * no necesita paginación. Cache-first igual que el resto de datos de Inicio. */
export function usePresupuestoSemana() {
  const [filas, setFilas] = useState<PresupuestoSemana[]>(() => leerCacheLocal<PresupuestoSemana[]>(CLAVE_CACHE) ?? [])
  const [loading, setLoading] = useState(() => leerCacheLocal<PresupuestoSemana[]>(CLAVE_CACHE) === null)

  const refetch = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('presupuestos_semana')
        .select('anio, semana, racimos_presupuestados, cajas_20kg_presupuestadas, cajas_ha_presupuestadas')
      if (error) throw new Error(error.message)
      setFilas(data ?? [])
      try {
        localStorage.setItem(CLAVE_CACHE, JSON.stringify(data ?? []))
      } catch {
        // localStorage lleno o no disponible: sin respaldo para la próxima
        // vez sin señal, no afecta la carga actual.
      }
    } catch {
      // Sin conexión o error de red: se queda con lo último en caché.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { filas, loading, refetch }
}
