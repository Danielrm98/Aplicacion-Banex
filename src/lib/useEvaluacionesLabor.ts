import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { useAuth } from './AuthContext'
import { fechaLocalHoy } from './fechaLocal'
import { obtenerUbicacionActual, type MotivoSinUbicacion } from './ubicacionDispositivo'

export type Calificacion = 'bien' | 'regular' | 'malo'

export interface EvaluacionLabor {
  id: string
  finca: string
  lote: string
  labor: string
  calificacion: Calificacion
  comentario: string | null
  operario_id: string
  latitud: number | null
  longitud: number | null
  precision_metros: number | null
  created_at: string
}

export interface NuevaEvaluacionLabor {
  finca: string
  lote: string
  labor: string
  calificacion: Calificacion
  comentario: string | null
}

export async function registrarEvaluacionLabor(
  input: NuevaEvaluacionLabor,
): Promise<{ motivoSinUbicacion: MotivoSinUbicacion | null }> {
  const { data: userData } = await supabase.auth.getUser()
  const operarioId = userData.user?.id
  if (!operarioId) throw new Error('Sesión no disponible. Vuelve a iniciar sesión.')

  const { ubicacion, motivo } = await obtenerUbicacionActual()

  const { error } = await supabase.from('evaluaciones_labor').insert({
    ...input,
    operario_id: operarioId,
    latitud: ubicacion?.latitud ?? null,
    longitud: ubicacion?.longitud ?? null,
    precision_metros: ubicacion?.precision_metros ?? null,
  })
  if (error) throw error
  return { motivoSinUbicacion: motivo }
}

// Solo admin (ver RLS): para borrar registros de prueba o errores de captura.
export async function eliminarEvaluacionLabor(id: string): Promise<void> {
  const { error } = await supabase.from('evaluaciones_labor').delete().eq('id', id)
  if (error) throw error
}

// Resumen del propio operario, para que vea de un vistazo lo que lleva
// evaluado en su recorrido de hoy.
export function useEvaluacionesDeHoy() {
  const { session } = useAuth()
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionLabor[]>([])
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    if (!session) {
      setEvaluaciones([])
      setLoading(false)
      return
    }
    setLoading(true)
    const hoy = fechaLocalHoy()
    const { data } = await supabase
      .from('evaluaciones_labor')
      .select('*')
      .eq('operario_id', session.user.id)
      .gte('created_at', `${hoy}T00:00:00`)
      .order('created_at', { ascending: false })
    setEvaluaciones(data ?? [])
    setLoading(false)
  }, [session])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { evaluaciones, loading, refetch }
}

export interface FiltrosEvaluacionesLabor {
  finca?: string
  calificacion?: Calificacion
  desde?: string
  hasta?: string
}

// Para la pestaña "Seguimiento" de admin/admin_lectura: historial
// completo (todas las fincas/operarios), con filtros opcionales.
export function useEvaluacionesLabor(filtros: FiltrosEvaluacionesLabor) {
  const [evaluaciones, setEvaluaciones] = useState<EvaluacionLabor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    let query = supabase.from('evaluaciones_labor').select('*').order('created_at', { ascending: false })
    if (filtros.finca) query = query.eq('finca', filtros.finca)
    if (filtros.calificacion) query = query.eq('calificacion', filtros.calificacion)
    if (filtros.desde) query = query.gte('created_at', `${filtros.desde}T00:00:00`)
    if (filtros.hasta) query = query.lte('created_at', `${filtros.hasta}T23:59:59`)

    const { data, error } = await query
    if (error) setError(error.message)
    else {
      setError(null)
      setEvaluaciones(data ?? [])
    }
    setLoading(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.finca, filtros.calificacion, filtros.desde, filtros.hasta])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { evaluaciones, loading, error, refetch }
}
