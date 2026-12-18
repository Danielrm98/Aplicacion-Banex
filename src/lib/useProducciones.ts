import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { conCacheLocal, leerCacheLocal } from './consultaConCache'
import type { Produccion } from '../types/produccion'

export interface Filtros {
  semana?: number
  fecha?: string
  finca?: string
}

const CLAVE_CACHE_BASE = 'approban_cache_producciones'
const TAMANO_PAGINA = 1000
// Más alto que el límite por defecto: con el histórico ya cargado,
// `producciones` supera ampliamente las 1000 filas por página de PostgREST,
// así que sin filtro (o con un filtro amplio) esto puede necesitar varias
// idas y vueltas — y en datos móviles (3G/4G con mala señal) una consulta
// sin filtrar puede tardar bastante más que en wifi/PC.
const LIMITE_MS = 45000

// Se guarda una copia por cada combinación de filtros usada, así que el
// Historial puede mostrar sin señal lo último que se vio con esos mismos
// filtros (por ejemplo, la vista sin filtrar que es la que se abre siempre
// de primeras).
function claveCache(filtros: Filtros): string {
  return `${CLAVE_CACHE_BASE}_${JSON.stringify(filtros)}`
}

/** PostgREST solo devuelve 1000 filas por consulta por defecto — con el
 * histórico importado, `producciones` ya supera eso de sobra. Sin paginar,
 * un filtro amplio (o sin filtro) se quedaba calladamente con solo las 1000
 * filas más recientes y subcontaba todo lo demás (cajas, racimos, etc.) en
 * Reportes/Historial. El `.order('id')` extra es obligatorio: sin un
 * segundo criterio de orden fijo, dos filas con la misma fecha podían caer
 * en cualquier página y perderse o duplicarse entre una y otra. */
export async function traerTodasLasProducciones(filtros: Filtros): Promise<Produccion[]> {
  const todas: Produccion[] = []
  let desde = 0
  for (;;) {
    let query = supabase.from('producciones').select('*, items:produccion_items(*), transportes(*)')
    if (filtros.semana) query = query.eq('semana', filtros.semana)
    if (filtros.fecha) query = query.eq('fecha', filtros.fecha)
    if (filtros.finca) query = query.eq('finca', filtros.finca)

    const { data, error } = await query
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .range(desde, desde + TAMANO_PAGINA - 1)
    if (error) throw new Error(error.message)
    todas.push(...((data ?? []) as unknown as Produccion[]))
    if (!data || data.length < TAMANO_PAGINA) break
    desde += TAMANO_PAGINA
  }
  return todas
}

export function useProducciones(filtros: Filtros) {
  const [registros, setRegistros] = useState<Produccion[]>(() => leerCacheLocal<Produccion[]>(claveCache(filtros)) ?? [])
  const [loading, setLoading] = useState(() => leerCacheLocal<Produccion[]>(claveCache(filtros)) === null)
  const [error, setError] = useState<string | null>(null)
  // true cuando lo que se está mostrando viene de una copia guardada porque
  // la consulta actual no llegó a tiempo (o falló) — p. ej. en datos móviles
  // con una consulta sin filtrar (todo el histórico). A diferencia de
  // `error`, esto no bloquea nada: solo avisa que puede faltar lo más
  // reciente (como una semana que ya se capturó pero aún no llegó a esta
  // copia local).
  const [stale, setStale] = useState(false)

  const refetch = useCallback(async () => {
    const { data, error, stale } = await conCacheLocal<Produccion[]>(
      claveCache(filtros),
      async () => {
        try {
          return { data: await traerTodasLasProducciones(filtros), error: null }
        } catch (err) {
          return { data: null, error: { message: err instanceof Error ? err.message : 'No se pudieron cargar los registros.' } }
        }
      },
      undefined,
      LIMITE_MS,
    )

    if (error) {
      setError(error)
    } else {
      setError(null)
      setRegistros(data ?? [])
    }
    setStale(stale)
    setLoading(false)
    // Dependencias por campo (no el objeto filtros completo): quien llama
    // (EntryPage, ProductionForm, etc.) suele pasar un literal nuevo en cada
    // render, así que depender del objeto entero recrearía refetch sin
    // parar y dispararía una tanda infinita de peticiones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.semana, filtros.fecha, filtros.finca])

  useEffect(() => {
    // Al cambiar de filtros se muestra de una vez lo guardado para esa
    // combinación (si hay) mientras llega la versión actualizada, en vez de
    // quedar en blanco un momento.
    const cacheado = leerCacheLocal<Produccion[]>(claveCache(filtros))
    if (cacheado !== null) {
      setRegistros(cacheado)
      setLoading(false)
    } else {
      setLoading(true)
    }
    refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refetch])

  return { registros, loading, error, stale, refetch }
}
