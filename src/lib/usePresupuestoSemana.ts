import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'

export interface PresupuestoSemana {
  anio: number
  semana: number
  // 'TOTAL' es el consolidado de todo el grupo; cualquier otro valor es el
  // nombre de una finca del catálogo (ver HOJAS_POR_FINCA en
  // importarPresupuestoExcel.ts).
  finca: string
  racimos_presupuestados: number | null
  cajas_20kg_presupuestadas: number | null
  cajas_ha_presupuestadas: number | null
}

// _v2 porque ahora trae finca (antes era un solo consolidado por semana) —
// así un caché viejo en el navegador de alguien no rompe el render al
// faltarle el campo.
const CLAVE_CACHE = 'approban_cache_presupuesto_semana_v2'

function cacheValida(valor: PresupuestoSemana[] | null): valor is PresupuestoSemana[] {
  return Array.isArray(valor) && valor.every((f) => typeof f.finca === 'string')
}

/** Presupuesto semanal del grupo y por finca (racimos y cajas de 20kg),
 * importado desde Catálogo → Presupuesto. Es una tabla chica (una fila por
 * semana+finca del año), no necesita paginación. Cache-first igual que el
 * resto de datos de Inicio. */
export function usePresupuestoSemana() {
  const [filas, setFilas] = useState<PresupuestoSemana[]>(() => {
    const cache = leerCacheLocal<PresupuestoSemana[]>(CLAVE_CACHE)
    return cacheValida(cache) ? cache : []
  })
  const [loading, setLoading] = useState(() => !cacheValida(leerCacheLocal<PresupuestoSemana[]>(CLAVE_CACHE)))

  const refetch = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('presupuestos_semana')
        .select('anio, semana, finca, racimos_presupuestados, cajas_20kg_presupuestadas, cajas_ha_presupuestadas')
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
