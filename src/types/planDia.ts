export interface PlanDiaItem {
  id: string
  plan_id: string
  referencia: string
  pallets_plan: number
  cajas_plan: number
  created_at: string
}

export interface PlanDia {
  id: string
  user_id: string
  fecha: string
  finca: string
  created_at: string
  items: PlanDiaItem[]
}

export type PlanDiaItemInput = Omit<PlanDiaItem, 'id' | 'plan_id' | 'created_at'>
export type PlanDiaHeaderInput = Pick<PlanDia, 'fecha' | 'finca'>
