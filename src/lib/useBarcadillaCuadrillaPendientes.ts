import { useCallback, useEffect, useState } from 'react'
import { leerColaCuadrilla, type CuadrillaPendiente } from './colaBarcadillaCuadrilla'

export function useBarcadillaCuadrillaPendientes() {
  const [pendientes, setPendientes] = useState<CuadrillaPendiente[]>([])
  const [cargado, setCargado] = useState(false)

  const recargar = useCallback(async () => {
    setPendientes(await leerColaCuadrilla())
    setCargado(true)
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  return { pendientes, cargado, recargar }
}
