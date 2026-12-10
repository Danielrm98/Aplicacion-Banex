import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import type { BarcadillaViaje } from '../types/barcadillaViaje'

/** Viajes de barcadilla de una fecha, para un conjunto de lotes (los de la
 * finca seleccionada) — dataset chico (un solo día), sin necesidad de caché
 * ni paginación. */
export function useBarcadillaViajes(loteIds: string[], fecha: string) {
  const [viajes, setViajes] = useState<BarcadillaViaje[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const claveLotes = loteIds.join(',')

  const refetch = useCallback(async () => {
    if (loteIds.length === 0) {
      setViajes([])
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase
      .from('barcadilla_viajes')
      .select('*, recusados:barcadilla_viaje_recusados(codigo, cantidad)')
      .in('lote_id', loteIds)
      .eq('fecha', fecha)
      .order('hora')
    if (error) {
      setError(error.message)
    } else {
      setError(null)
      setViajes(data ?? [])
    }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveLotes, fecha])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { viajes, loading, error, refetch }
}
