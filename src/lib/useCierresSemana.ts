import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'

export interface CierreSemanaFinca {
  anio: number
  semana: number
  finca: string
  finalizado: boolean
}

const CLAVE_CACHE = 'approban_cache_cierres_semana_v1'
const TAMANO_PAGINA = 1000

function cacheValida(valor: CierreSemanaFinca[] | null): valor is CierreSemanaFinca[] {
  return Array.isArray(valor)
}

async function traerTodos(): Promise<CierreSemanaFinca[]> {
  const todos: CierreSemanaFinca[] = []
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('cierres_semana_finca')
      .select('anio, semana, finca, finalizado')
      .range(desde, desde + TAMANO_PAGINA - 1)
    if (error) throw new Error(error.message)
    todos.push(...(data ?? []))
    if (!data || data.length < TAMANO_PAGINA) break
    desde += TAMANO_PAGINA
  }
  return todos
}

/** "Finalizó proceso semanal" de Cumplimiento semanal (Plan, solo admin):
 * un interruptor manual por finca+semana, sin relación con el % de
 * cumplimiento. Mismo patrón cache-first que usePlanCajas20kgPorSemana. */
export function useCierresSemana() {
  const [cierres, setCierres] = useState<CierreSemanaFinca[]>(() => {
    const cache = leerCacheLocal<CierreSemanaFinca[]>(CLAVE_CACHE)
    return cacheValida(cache) ? cache : []
  })
  const [loading, setLoading] = useState(() => !cacheValida(leerCacheLocal<CierreSemanaFinca[]>(CLAVE_CACHE)))

  const refetch = useCallback(async () => {
    try {
      const data = await traerTodos()
      setCierres(data)
      try {
        localStorage.setItem(CLAVE_CACHE, JSON.stringify(data))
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

  function estaFinalizado(anio: number, semana: number, finca: string): boolean {
    return cierres.some((c) => c.anio === anio && c.semana === semana && c.finca === finca && c.finalizado)
  }

  async function marcarFinalizado(anio: number, semana: number, finca: string, valor: boolean): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('cierres_semana_finca')
      .upsert(
        { anio, semana, finca, finalizado: valor, updated_at: new Date().toISOString(), updated_by: user?.id },
        { onConflict: 'anio,semana,finca' },
      )
    if (error) throw new Error(error.message)
    await refetch()
  }

  return { loading, estaFinalizado, marcarFinalizado }
}
