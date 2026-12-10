import { useCallback, useEffect, useState } from 'react'
import { leerColaBarcadilla, type ViajeBarcadillaPendiente } from './colaBarcadilla'

export function useBarcadillaPendientes() {
  const [pendientes, setPendientes] = useState<ViajeBarcadillaPendiente[]>([])
  const [cargado, setCargado] = useState(false)

  const recargar = useCallback(async () => {
    setPendientes(await leerColaBarcadilla())
    setCargado(true)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  return { pendientes, cargado, recargar }
}
