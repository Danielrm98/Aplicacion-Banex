import { useCallback, useEffect, useState } from 'react'
import { leerColaResponsable, type ResponsableBarcadillaPendiente } from './colaBarcadillaResponsable'

export function useBarcadillaResponsablePendientes() {
  const [pendientes, setPendientes] = useState<ResponsableBarcadillaPendiente[]>([])
  const [cargado, setCargado] = useState(false)

  const recargar = useCallback(async () => {
    setPendientes(await leerColaResponsable())
    setCargado(true)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  return { pendientes, cargado, recargar }
}
