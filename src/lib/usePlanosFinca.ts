import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

const BUCKET = 'planos'

export interface PlanoFinca {
  id: string
  finca: string
  nombre: string
  storage_path: string
  created_at: string
}

export function usePlanosFinca(finca: string) {
  const [planos, setPlanos] = useState<PlanoFinca[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('planos_finca')
      .select('*')
      .eq('finca', finca)
      .order('created_at', { ascending: false })
    if (error) setError(error.message)
    else {
      setError(null)
      setPlanos(data ?? [])
    }
    setLoading(false)
  }, [finca])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { planos, loading, error, refetch }
}

export async function subirPlanoFinca(finca: string, file: File): Promise<void> {
  const ruta = `${finca}/${Date.now()}_${file.name}`
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(ruta, file)
  if (uploadError) throw uploadError

  const { error: insertError } = await supabase
    .from('planos_finca')
    .insert({ finca, nombre: file.name, storage_path: ruta })
  if (insertError) throw insertError
}

export async function eliminarPlanoFinca(id: string, storagePath: string): Promise<void> {
  const { error: removeError } = await supabase.storage.from(BUCKET).remove([storagePath])
  if (removeError) throw removeError

  const { error: deleteError } = await supabase.from('planos_finca').delete().eq('id', id)
  if (deleteError) throw deleteError
}

export async function urlPlanoFinca(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 300)
  if (error) throw error
  return data.signedUrl
}
