import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

export interface LaborEvaluacion {
  id: string
  nombre: string
  orden: number
  activo: boolean
}

export function useLaboresEvaluacion() {
  const [labores, setLabores] = useState<LaborEvaluacion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.from('labores_evaluacion').select('*').order('orden').order('nombre')
    if (error) setError(error.message)
    else {
      setError(null)
      setLabores(data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { labores, loading, error, refetch }
}

export async function agregarLabor(nombre: string): Promise<void> {
  const { error } = await supabase.from('labores_evaluacion').insert({ nombre })
  if (error) throw error
}

export async function cambiarActivoLabor(id: string, activo: boolean): Promise<void> {
  const { error } = await supabase.from('labores_evaluacion').update({ activo }).eq('id', id)
  if (error) throw error
}
