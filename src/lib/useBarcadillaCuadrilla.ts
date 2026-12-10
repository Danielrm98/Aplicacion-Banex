import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import type { BarcadillaCuadrilla } from '../types/barcadillaCuadrilla'

/** Cuadrilla (puyero/garrucheros) de una finca/fecha — tiene su propia
 * columna `finca`, así que se filtra directo, sin pasar por lotes. */
export function useBarcadillaCuadrilla(finca: string, fecha: string) {
  const [cuadrilla, setCuadrilla] = useState<BarcadillaCuadrilla[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    if (!finca) {
      setCuadrilla([])
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase
      .from('barcadilla_cuadrilla')
      .select('*')
      .eq('finca', finca)
      .eq('fecha', fecha)
      .order('created_at')
    if (error) {
      setError(error.message)
    } else {
      setError(null)
      setCuadrilla(data ?? [])
    }
    setLoading(false)
  }, [finca, fecha])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { cuadrilla, loading, error, refetch }
}
