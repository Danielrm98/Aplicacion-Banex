export const EDADES_BARCADILLA = [7, 8, 9, 10, 11, 12] as const
export type EdadBarcadilla = (typeof EDADES_BARCADILLA)[number]

export interface BarcadillaViaje {
  id: string
  lote_id: string
  user_id: string
  fecha: string
  anio: number
  semana: number
  hora: string | null
  garruchero: string | null
  numero_cuadrilla: number | null
  racimos_edad_7: number
  racimos_edad_8: number
  racimos_edad_9: number
  racimos_edad_10: number
  racimos_edad_11: number
  racimos_edad_12: number
  created_at: string
}

export type BarcadillaViajeInput = Omit<BarcadillaViaje, 'created_at'>
