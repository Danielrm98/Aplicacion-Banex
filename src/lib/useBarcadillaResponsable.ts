import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import type { BarcadillaResponsable } from '../types/barcadillaResponsable'

/** Responsable del registro (nombre + firma) por cuadrilla, de una finca/fecha. */
export function useBarcadillaResponsable(finca: string, fecha: string) {
  const [responsables, setResponsables] = useState<BarcadillaResponsable[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    if (!finca) {
      setResponsables([])
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase.from('barcadilla_responsable').select('*').eq('finca', finca).eq('fecha', fecha)
    if (error) {
      setError(error.message)
    } else {
      setError(null)
      setResponsables(data ?? [])
    }
    setLoading(false)
  }, [finca, fecha])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { responsables, loading, error, refetch }
}
