import { supabase } from './supabaseClient'
import { conLimite } from './promesaConLimite'
import { esErrorDeRed, LIMITE_ENVIO_MS } from './colaRegistros'
import { ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, EVENTO_COLA_CAMBIO, conAlmacen } from './bdOffline'
import type { BarcadillaCuadrillaInput } from '../types/barcadillaCuadrilla'

export interface CuadrillaPendiente {
  clave: string // = payload.id, generado en el cliente al agregar la persona
  payload: BarcadillaCuadrillaInput
  creadoEn: string
  intentos: number
  ultimoError: string | null
}

export async function agregarCuadrillaACola(payload: BarcadillaCuadrillaInput): Promise<void> {
  const pendiente: CuadrillaPendiente = {
    clave: payload.id,
    payload,
    creadoEn: new Date().toISOString(),
    intentos: 0,
    ultimoError: null,
  }
  await conAlmacen(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readwrite', (almacen) => almacen.put(pendiente))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

/** Si falla (IndexedDB no disponible) se trata como "sin pendientes". */
export async function leerColaCuadrilla(): Promise<CuadrillaPendiente[]> {
  try {
    return await conAlmacen<CuadrillaPendiente[]>(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readonly', (almacen) => almacen.getAll())
  } catch {
    return []
  }
}

export async function enviarCuadrilla(payload: BarcadillaCuadrillaInput): Promise<void> {
  const { error } = await supabase.from('barcadilla_cuadrilla').upsert(payload, { onConflict: 'id' })
  if (error) throw error
}

/** Quita a alguien ya guardado en el servidor (no uno todavía pendiente en la cola). */
export async function eliminarCuadrilla(id: string): Promise<void> {
  const { error } = await supabase.from('barcadilla_cuadrilla').delete().eq('id', id)
  if (error) throw error
}

async function quitarSiNoCambio(pendiente: CuadrillaPendiente) {
  const actual = await conAlmacen<CuadrillaPendiente | undefined>(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readonly', (almacen) =>
    almacen.get(pendiente.clave),
  )
  if (actual && actual.creadoEn === pendiente.creadoEn) {
    await conAlmacen(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readwrite', (almacen) => almacen.delete(pendiente.clave))
  }
}

export async function descartarCuadrillaPendiente(clave: string): Promise<void> {
  await conAlmacen(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readwrite', (almacen) => almacen.delete(clave))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

async function marcarIntento(pendiente: CuadrillaPendiente, error: string) {
  await conAlmacen(ALMACEN_BARCADILLA_CUADRILLA_PENDIENTES, 'readwrite', (almacen) =>
    almacen.put({ ...pendiente, intentos: pendiente.intentos + 1, ultimoError: error }),
  )
}

/** Intenta sincronizar toda la cola; se detiene si detecta que ya no hay conexión. */
export async function sincronizarColaCuadrilla(): Promise<{ sincronizados: number; pendientes: number }> {
  let sincronizados = 0
  for (const pendiente of await leerColaCuadrilla()) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) break
    try {
      await conLimite(enviarCuadrilla(pendiente.payload), LIMITE_ENVIO_MS)
      await quitarSiNoCambio(pendiente)
      sincronizados++
    } catch (err) {
      if (esErrorDeRed(err)) break
      await marcarIntento(pendiente, err instanceof Error ? err.message : 'Error desconocido')
    }
  }
  return { sincronizados, pendientes: (await leerColaCuadrilla()).length }
}
