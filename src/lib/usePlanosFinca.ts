import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

const BUCKET = 'planos'

// Sin esto, Supabase sube el archivo como "text/plain" (su valor por
// defecto) y el celular ya no sabe que es un mapa: solo lo descarga en vez
// de ofrecer abrirlo en Google Earth/Maps.
const CONTENT_TYPE_POR_EXTENSION: Record<string, string> = {
  kmz: 'application/vnd.google-earth.kmz',
  kml: 'application/vnd.google-earth.kml+xml',
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

function contentTypeDe(nombreArchivo: string): string {
  const extension = nombreArchivo.split('.').pop()?.toLowerCase() ?? ''
  return CONTENT_TYPE_POR_EXTENSION[extension] ?? 'application/octet-stream'
}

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
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, file, { contentType: contentTypeDe(file.name) })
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
