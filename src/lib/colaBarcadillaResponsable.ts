import { supabase } from './supabaseClient'
import { conLimite } from './promesaConLimite'
import { esErrorDeRed, LIMITE_ENVIO_MS } from './colaRegistros'
import { ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, EVENTO_COLA_CAMBIO, conAlmacen } from './bdOffline'
import type { BarcadillaResponsableInput } from '../types/barcadillaResponsable'

function claveDe(payload: BarcadillaResponsableInput): string {
  return `${payload.finca}_${payload.fecha}_${payload.numero_cuadrilla}`
}

export interface ResponsableBarcadillaPendiente {
  clave: string
  payload: BarcadillaResponsableInput
  creadoEn: string
  intentos: number
  ultimoError: string | null
}

/** Guarda la última versión (nombre + firma); si el operario la rehace sin señal, reemplaza la anterior. */
export async function agregarResponsableACola(payload: BarcadillaResponsableInput): Promise<void> {
  const pendiente: ResponsableBarcadillaPendiente = {
    clave: claveDe(payload),
    payload,
    creadoEn: new Date().toISOString(),
    intentos: 0,
    ultimoError: null,
  }
  await conAlmacen(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readwrite', (almacen) => almacen.put(pendiente))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

/** Si falla (IndexedDB no disponible) se trata como "sin pendientes". */
export async function leerColaResponsable(): Promise<ResponsableBarcadillaPendiente[]> {
  try {
    return await conAlmacen<ResponsableBarcadillaPendiente[]>(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readonly', (almacen) =>
      almacen.getAll(),
    )
  } catch {
    return []
  }
}

export async function enviarResponsable(payload: BarcadillaResponsableInput): Promise<void> {
  const { error } = await supabase.from('barcadilla_responsable').upsert(payload, { onConflict: 'finca,fecha,numero_cuadrilla' })
  if (error) throw error
}

async function quitarSiNoCambio(pendiente: ResponsableBarcadillaPendiente) {
  const actual = await conAlmacen<ResponsableBarcadillaPendiente | undefined>(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readonly', (almacen) =>
    almacen.get(pendiente.clave),
  )
  if (actual && actual.creadoEn === pendiente.creadoEn) {
    await conAlmacen(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readwrite', (almacen) => almacen.delete(pendiente.clave))
  }
}

export async function descartarResponsablePendiente(clave: string): Promise<void> {
  await conAlmacen(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readwrite', (almacen) => almacen.delete(clave))
  window.dispatchEvent(new Event(EVENTO_COLA_CAMBIO))
}

async function marcarIntento(pendiente: ResponsableBarcadillaPendiente, error: string) {
  await conAlmacen(ALMACEN_BARCADILLA_RESPONSABLE_PENDIENTES, 'readwrite', (almacen) =>
    almacen.put({ ...pendiente, intentos: pendiente.intentos + 1, ultimoError: error }),
  )
}

/** Intenta sincronizar toda la cola; se detiene si detecta que ya no hay conexión. */
export async function sincronizarColaResponsable(): Promise<{ sincronizados: number; pendientes: number }> {
  let sincronizados = 0
  for (const pendiente of await leerColaResponsable()) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) break
    try {
      await conLimite(enviarResponsable(pendiente.payload), LIMITE_ENVIO_MS)
      await quitarSiNoCambio(pendiente)
      sincronizados++
    } catch (err) {
      if (esErrorDeRed(err)) break
      await marcarIntento(pendiente, err instanceof Error ? err.message : 'Error desconocido')
    }
  }
  return { sincronizados, pendientes: (await leerColaResponsable()).length }
}
