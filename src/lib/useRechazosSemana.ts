import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'
import { fincasEquivalentes } from './fincasUnificadas'

export interface RechazoSemana {
  anio: number
  semana: number
  // 'TOTAL' es el consolidado de todo el grupo; cualquier otro valor es el
  // nombre de una finca del catálogo (ver importarRechazosExcel.ts).
  finca: string
  cajas_rechazadas_calidad: number | null
  cajas_rechazadas_manejo: number | null
  cajas_20kg_rechazadas: number | null
  cajas_20kg_rechazadas_calidad: number | null
  cajas_20kg_rechazadas_manejo: number | null
}

export interface RangoRechazo {
  cajasRechazadasCalidad: number
  cajasRechazadasManejo: number
  cajas20kgRechazadas: number
  cajas20kgRechazadasCalidad: number
  cajas20kgRechazadasManejo: number
}

/** Suma el rechazo de `filas` cuyo año sea `anio` y cuya semana esté entre
 * `desde` y `hasta` (ambas inclusive), de la finca dada (incluyendo sus
 * nombres viejos ya unificados) o del 'TOTAL' si no se pasa `finca`. */
export function sumarRangoRechazos(
  filas: RechazoSemana[] | undefined,
  anio: number,
  desde: number,
  hasta: number,
  finca?: string | null,
): RangoRechazo {
  const fincasValidas = finca ? fincasEquivalentes(finca) : ['TOTAL']
  let cajasRechazadasCalidad = 0
  let cajasRechazadasManejo = 0
  let cajas20kgRechazadas = 0
  let cajas20kgRechazadasCalidad = 0
  let cajas20kgRechazadasManejo = 0
  for (const f of filas ?? []) {
    if (f.anio !== anio || f.semana < desde || f.semana > hasta) continue
    if (!fincasValidas.includes(f.finca)) continue
    cajasRechazadasCalidad += f.cajas_rechazadas_calidad ?? 0
    cajasRechazadasManejo += f.cajas_rechazadas_manejo ?? 0
    cajas20kgRechazadas += f.cajas_20kg_rechazadas ?? 0
    cajas20kgRechazadasCalidad += f.cajas_20kg_rechazadas_calidad ?? 0
    cajas20kgRechazadasManejo += f.cajas_20kg_rechazadas_manejo ?? 0
  }
  return { cajasRechazadasCalidad, cajasRechazadasManejo, cajas20kgRechazadas, cajas20kgRechazadasCalidad, cajas20kgRechazadasManejo }
}

// _v2 porque ahora cada fila también trae el 20kg equivalente por tipo
// (antes solo el combinado) — un caché viejo no traería esos dos campos.
const CLAVE_CACHE = 'approban_cache_rechazos_semana_v2'

function cacheValida(valor: RechazoSemana[] | null): valor is RechazoSemana[] {
  return Array.isArray(valor) && valor.every((f) => typeof f.finca === 'string')
}

/** Rechazo semanal por calidad y por manejo, del grupo y por finca,
 * importado desde Catálogo → Rechazos (hoja "BD Producción Diaria" del
 * Excel de producción diaria). Tabla chica, no necesita paginación.
 * Cache-first igual que el resto de datos de Inicio. */
export function useRechazosSemana() {
  const [filas, setFilas] = useState<RechazoSemana[]>(() => {
    const cache = leerCacheLocal<RechazoSemana[]>(CLAVE_CACHE)
    return cacheValida(cache) ? cache : []
  })
  const [loading, setLoading] = useState(() => !cacheValida(leerCacheLocal<RechazoSemana[]>(CLAVE_CACHE)))

  const refetch = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('rechazos_semana')
        .select(
          'anio, semana, finca, cajas_rechazadas_calidad, cajas_rechazadas_manejo, cajas_20kg_rechazadas, cajas_20kg_rechazadas_calidad, cajas_20kg_rechazadas_manejo',
        )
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
