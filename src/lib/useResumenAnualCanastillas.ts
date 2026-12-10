import { useCallback, useEffect, useState } from 'react'
import { traerTodos } from './useConsolidadoCanastillas'

export interface ProduccionCanastillaPorFinca {
  finca: string
  canastillas: number
}

export interface VentaCanastillaPorFinca {
  finca: string
  cantidad: number
  cantidad_obsequio: number
  cantidad_repique: number
}

interface DatosAnuales {
  producciones: ProduccionCanastillaPorFinca[]
  ventas: VentaCanastillaPorFinca[]
}

const SIN_DATOS: DatosAnuales = { producciones: [], ventas: [] }

/** Todo lo registrado en un año (todas las fincas), para el "Resumen anual"
 * de Venta de canastillas — paginado con `traerTodos` (PostgREST tope 1000
 * filas), ya que un año completo de todas las fincas fácilmente lo supera.
 * Sin caché local: es un reporte de administrador, no algo que haga falta
 * ver sin señal en el campo. */
export function useResumenAnualCanastillas(anio: number) {
  const [datos, setDatos] = useState<DatosAnuales>(SIN_DATOS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refetch = useCallback(async () => {
    setLoading(true)
    try {
      const desde = `${anio}-01-01`
      const hasta = `${anio + 1}-01-01`
      const [producciones, ventas] = await Promise.all([
        traerTodos<ProduccionCanastillaPorFinca>('producciones', 'id, fecha, finca, canastillas', desde, hasta),
        traerTodos<VentaCanastillaPorFinca>(
          'ventas_canastillas',
          'id, fecha, finca, cantidad, cantidad_obsequio, cantidad_repique',
          desde,
          hasta,
        ),
      ])
      setDatos({ producciones, ventas })
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el resumen anual.')
    } finally {
      setLoading(false)
    }
  }, [anio])

  useEffect(() => {
    refetch()
  }, [refetch])

  return { ...datos, loading, error, refetch }
}
