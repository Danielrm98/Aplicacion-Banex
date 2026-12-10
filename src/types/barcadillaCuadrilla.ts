export const ROLES_CUADRILLA = ['Puyero', 'Garruchero'] as const
export type RolCuadrilla = (typeof ROLES_CUADRILLA)[number]

export interface BarcadillaCuadrilla {
  id: string
  user_id: string
  finca: string
  fecha: string
  numero_cuadrilla: number
  nombre: string
  rol: RolCuadrilla
  created_at: string
}

export type BarcadillaCuadrillaInput = Omit<BarcadillaCuadrilla, 'created_at'>
