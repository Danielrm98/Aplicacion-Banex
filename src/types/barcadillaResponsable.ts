export interface BarcadillaResponsable {
  id: string
  user_id: string
  finca: string
  fecha: string
  numero_cuadrilla: number
  nombre: string
  firma: string // PNG en data URL (base64)
  created_at: string
}

export type BarcadillaResponsableInput = Omit<BarcadillaResponsable, 'id' | 'created_at'>
