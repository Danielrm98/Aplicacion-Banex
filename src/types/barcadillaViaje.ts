export const EDADES_BARCADILLA = [7, 8, 9, 10, 11, 12] as const
export type EdadBarcadilla = (typeof EDADES_BARCADILLA)[number]

// Catálogo "RAZONES DE RECHAZO DE RACIMOS" del formato en papel.
export const RAZONES_RECHAZO = [
  { codigo: 'BR', descripcion: 'Maltrato' },
  { codigo: 'CW', descripcion: 'Daño insecto' },
  { codigo: 'DT', descripcion: 'Polvo' },
  { codigo: 'GR', descripcion: 'Grasa' },
  { codigo: 'LS', descripcion: 'Mancha de látex' },
  { codigo: 'ML', descripcion: 'Deforme' },
  { codigo: 'MS', descripcion: 'Mancha madurez' },
  { codigo: 'OG', descripcion: 'Sobre grado' },
  { codigo: 'RPT', descripcion: 'Maduro' },
  { codigo: 'RR', descripcion: 'Óxido rojo' },
  { codigo: 'SP', descripcion: 'Speckling' },
  { codigo: 'UG', descripcion: 'Bajo grado' },
  { codigo: 'YB', descripcion: 'Quema sol' },
  { codigo: '01', descripcion: 'Caída cable' },
  { codigo: '02', descripcion: 'Fruta pobre' },
  { codigo: '03', descripcion: 'Sin cinta' },
  { codigo: '04', descripcion: 'Hongo' },
  { codigo: '05', descripcion: 'Daño animal' },
] as const
export type CodigoRechazo = (typeof RAZONES_RECHAZO)[number]['codigo']

/** Forma liviana usada en pantalla/exportación: solo lo que se muestra. */
export interface BarcadillaRecusadoDetalle {
  codigo: string
  cantidad: number
}

/** Fila completa, tal como se guarda/envía a `barcadilla_viaje_recusados`. */
export interface BarcadillaRecusadoInput extends BarcadillaRecusadoDetalle {
  id: string
  viaje_id: string
}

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
  /** Embebido al leer (join con `barcadilla_viaje_recusados`); ausente si no se pidió. */
  recusados?: BarcadillaRecusadoDetalle[]
}

export type BarcadillaViajeInput = Omit<BarcadillaViaje, 'created_at' | 'recusados'>

/** Lo que viaja por la cola sin conexión: el viaje + sus racimos recusados (si hubo). */
export interface BarcadillaViajeConRecusados {
  viaje: BarcadillaViajeInput
  recusados: BarcadillaRecusadoInput[]
}
