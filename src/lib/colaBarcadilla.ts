import { supabase } from './supabaseClient'
import { conLimite } from './promesaConLimite'
import { esErrorDeRed, LIMITE_ENVIO_MS } from './colaRegistros'
import { ALMACEN_BARCADILLA_PENDIENTES, EVENTO_COLA_CAMBIO, conAlmacen } from './bdOffline'
import type { BarcadillaViajeConRecusados } from '../types/barcadillaViaje'

export interface ViajeBarcadillaPendiente {
  clave: string // = payload.viaje.id, generado en el cliente al crear el viaje
  payload: BarcadillaViajeConRecusados
  creadoEn: string
  intentos: number
  ultimoError: string | null
}

/** El id ya lo generó el cliente al crear el viaje (no una clave natural
 * como en repiques) — así un reintento siempre actualiza la misma fila,
 * nunca duplica un viaje. */
export async function agregarViajeACola(payload: BarcadillaViajeConRecusados): Promise<void> {
  const pendiente: ViajeBarcadillaPendiente = {
    clave: payload.viaje.id,
    payload,
    creadoEn: new Date().toISOString(),
    intentos: 0,
    ultimoError: null,
  }
  await conAlmacen(ALMACEN_BARCADILLA_PENDIENTES, 'readwrite', (almacen) => almacen.put(pendiente))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

/** Si falla (IndexedDB no disponible) se trata como "sin pendientes". */
export async function leerColaBarcadilla(): Promise<ViajeBarcadillaPendiente[]> {
  try {
    return await conAlmacen<ViajeBarcadillaPendiente[]>(ALMACEN_BARCADILLA_PENDIENTES, 'readonly', (almacen) => almacen.getAll())
  } catch {
    return []
  }
}

export async function enviarViaje(payload: BarcadillaViajeConRecusados): Promise<void> {
  const { error } = await supabase.from('barcadilla_viajes').upsert(payload.viaje, { onConflict: 'id' })
  if (error) throw error
  if (payload.recusados.length > 0) {
    const { error: errorRecusados } = await supabase.from('barcadilla_viaje_recusados').upsert(payload.recusados, { onConflict: 'id' })
    if (errorRecusados) throw errorRecusados
  }
}

/** Quita un viaje ya guardado en el servidor (no uno todavía pendiente en la cola). */
export async function eliminarViaje(id: string): Promise<void> {
  const { error } = await supabase.from('barcadilla_viajes').delete().eq('id', id)
  if (error) throw error
}

async function quitarSiNoCambio(pendiente: ViajeBarcadillaPendiente) {
  const actual = await conAlmacen<ViajeBarcadillaPendiente | undefined>(ALMACEN_BARCADILLA_PENDIENTES, 'readonly', (almacen) =>
    almacen.get(pendiente.clave),
  )
  if (actual && actual.creadoEn === pendiente.creadoEn) {
    await conAlmacen(ALMACEN_BARCADILLA_PENDIENTES, 'readwrite', (almacen) => almacen.delete(pendiente.clave))
  }
}

/** Para quitar un viaje de la cola a mano (ej. si se quitó el viaje antes de que alcanzara a sincronizar). */
export async function descartarViajePendiente(clave: string): Promise<void> {
  await conAlmacen(ALMACEN_BARCADILLA_PENDIENTES, 'readwrite', (almacen) => almacen.delete(clave))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

async function marcarIntento(pendiente: ViajeBarcadillaPendiente, error: string) {
  await conAlmacen(ALMACEN_BARCADILLA_PENDIENTES, 'readwrite', (almacen) =>
    almacen.put({ ...pendiente, intentos: pendiente.intentos + 1, ultimoError: error }),
  )
}

/** Intenta sincronizar toda la cola; se detiene si detecta que ya no hay conexión. */
export async function sincronizarColaBarcadilla(): Promise<{ sincronizados: number; pendientes: number }> {
  let sincronizados = 0
  for (const pendiente of await leerColaBarcadilla()) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) break
    try {
      await conLimite(enviarViaje(pendiente.payload), LIMITE_ENVIO_MS)
      await quitarSiNoCambio(pendiente)
      sincronizados++
    } catch (err) {
      if (esErrorDeRed(err)) break
      await marcarIntento(pendiente, err instanceof Error ? err.message : 'Error desconocido')
    }
  }
  return { sincronizados, pendientes: (await leerColaBarcadilla()).length }
}
