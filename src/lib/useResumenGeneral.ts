import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { leerCacheLocal } from './consultaConCache'
import { getIsoWeek, getIsoYear } from './isoWeek'
import { fincasEquivalentes } from './fincasUnificadas'
import { CANASTILLA_KG } from '../types/produccion'

export interface RacimosPorEdad {
  7: number
  8: number
  9: number
  10: number
  11: number
  12: number
}

export interface ResumenSemana {
  anio: number
  semana: number
  finca: string
  racimosPorEdad: RacimosPorEdad
  cajas20kg: number
  cajasCajaACaja: number
  // Para Merma (Reporte de novedades): kilos de canastillas + kilos de
  // fruta no vendida, mismo cálculo que ya usa aggregations.ts.
  kilosCanastillas: number
  kilosFrutaNoVendida: number
}

export interface ResumenGeneral {
  // Una entrada por año+semana con datos capturados, para poder sumar
  // cualquier rango de semanas que el usuario elija (filtro "comparar
  // semana X a semana Y" en Inicio) sin tener que volver a consultar
  // Supabase cada vez que cambia el rango.
  porSemana: ResumenSemana[]
}

export interface RangoResumen {
  racimosTotal: number
  racimosPorEdad: RacimosPorEdad
  cajas20kg: number
  cajasCajaACaja: number
  kilosCanastillas: number
  kilosFrutaNoVendida: number
}

const CERO_POR_EDAD: RacimosPorEdad = { 7: 0, 8: 0, 9: 0, 10: 0, 11: 0, 12: 0 }

/** Suma todas las semanas de `porSemana` cuyo año sea `anio` y cuya semana
 * esté entre `desde` y `hasta` (ambas inclusive). Si se pasa `finca`, solo
 * suma esa finca (incluyendo sus nombres viejos ya unificados, ver
 * fincasEquivalentes); si no, suma todas (el total del grupo, como antes). */
export function sumarRangoSemanas(
  porSemana: ResumenSemana[] | undefined,
  anio: number,
  desde: number,
  hasta: number,
  finca?: string | null,
): RangoResumen {
  const fincasValidas = finca ? fincasEquivalentes(finca) : null
  const porEdad: RacimosPorEdad = { ...CERO_POR_EDAD }
  let cajas20kg = 0
  let cajasCajaACaja = 0
  let kilosCanastillas = 0
  let kilosFrutaNoVendida = 0
  for (const s of porSemana ?? []) {
    if (s.anio !== anio || s.semana < desde || s.semana > hasta) continue
    if (fincasValidas && !fincasValidas.includes(s.finca)) continue
    porEdad[7] += s.racimosPorEdad[7]
    porEdad[8] += s.racimosPorEdad[8]
    porEdad[9] += s.racimosPorEdad[9]
    porEdad[10] += s.racimosPorEdad[10]
    porEdad[11] += s.racimosPorEdad[11]
    porEdad[12] += s.racimosPorEdad[12]
    cajas20kg += s.cajas20kg
    cajasCajaACaja += s.cajasCajaACaja
    kilosCanastillas += s.kilosCanastillas
    kilosFrutaNoVendida += s.kilosFrutaNoVendida
  }
  const racimosTotal = porEdad[7] + porEdad[8] + porEdad[9] + porEdad[10] + porEdad[11] + porEdad[12]
  return { racimosTotal, racimosPorEdad: porEdad, cajas20kg, cajasCajaACaja, kilosCanastillas, kilosFrutaNoVendida }
}

// _v5 porque ahora cada entrada de `porSemana` también trae kilosCanastillas
// y kilosFrutaNoVendida (antes solo cajas20kg/cajasCajaACaja) — un caché
// viejo no traería esos campos.
const CLAVE_CACHE = 'approban_cache_resumen_general_v5'
const TAMANO_PAGINA = 1000

function cacheValida(valor: ResumenGeneral | null): valor is ResumenGeneral {
  return !!valor && Array.isArray(valor.porSemana)
}

/** Suma racimos cosechados por edad (7-12 semanas), cajas de 20kg, cajas
 * caja a caja (cantidad_cajas, sin convertir) y kilos de merma
 * (canastillas + fruta no vendida) de TODAS las producciones
 * (todo el histórico), agrupado por finca+año+semana, paginado con
 * `.order('id')` como desempate estable — igual que el resto de consultas
 * sobre `producciones` que ya superan las 1000 filas por página de
 * PostgREST. */
async function calcular(): Promise<ResumenGeneral> {
  const porSemana = new Map<string, ResumenSemana>()
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('producciones')
      .select(
        'fecha, semana, finca, racimos_semana_7, racimos_semana_8, racimos_semana_9, racimos_semana_10, racimos_semana_11, racimos_semana_12, canastillas, fruta_no_vendida, items:produccion_items(cajas_20kg, cantidad_cajas)',
      )
      .order('id')
      .range(desde, desde + TAMANO_PAGINA - 1)
    if (error) throw new Error(error.message)
    for (const fila of data ?? []) {
      const anio = getIsoYear(fila.fecha)
      const semana = fila.semana ?? getIsoWeek(fila.fecha)
      const clave = `${fila.finca}-${anio}-${semana}`
      const acumulado =
        porSemana.get(clave) ?? {
          anio,
          semana,
          finca: fila.finca,
          racimosPorEdad: { ...CERO_POR_EDAD },
          cajas20kg: 0,
          cajasCajaACaja: 0,
          kilosCanastillas: 0,
          kilosFrutaNoVendida: 0,
        }

      acumulado.racimosPorEdad[7] += fila.racimos_semana_7 ?? 0
      acumulado.racimosPorEdad[8] += fila.racimos_semana_8 ?? 0
      acumulado.racimosPorEdad[9] += fila.racimos_semana_9 ?? 0
      acumulado.racimosPorEdad[10] += fila.racimos_semana_10 ?? 0
      acumulado.racimosPorEdad[11] += fila.racimos_semana_11 ?? 0
      acumulado.racimosPorEdad[12] += fila.racimos_semana_12 ?? 0
      for (const item of fila.items ?? []) {
        acumulado.cajas20kg += item.cajas_20kg ?? 0
        acumulado.cajasCajaACaja += item.cantidad_cajas ?? 0
      }
      acumulado.kilosCanastillas += (fila.canastillas ?? 0) * CANASTILLA_KG
      acumulado.kilosFrutaNoVendida += (fila.fruta_no_vendida ?? 0) * CANASTILLA_KG

      porSemana.set(clave, acumulado)
    }
    if (!data || data.length < TAMANO_PAGINA) break
    desde += TAMANO_PAGINA
  }
  return { porSemana: [...porSemana.values()] }
}

/** Resumen general para la landing de Inicio. Cache-first (igual que
 * useFincas/useProducciones): muestra lo último calculado mientras llega
 * la respuesta real, y nunca deja la tarjeta en blanco solo por una
 * conexión lenta. */
export function useResumenGeneral() {
  const [resumen, setResumen] = useState<ResumenGeneral | null>(() => {
    const cache = leerCacheLocal<ResumenGeneral>(CLAVE_CACHE)
    return cacheValida(cache) ? cache : null
  })
  const [loading, setLoading] = useState(() => !cacheValida(leerCacheLocal<ResumenGeneral>(CLAVE_CACHE)))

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
