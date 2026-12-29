export interface UbicacionDispositivo {
  latitud: number
  longitud: number
  precision_metros: number | null
}

// Se usa al registrar una evaluación: una acción directa del usuario con
// la app abierta en pantalla (no es rastreo en segundo plano, que el
// navegador no permite). Nunca lanza error — sin permiso, sin soporte o
// sin señal GPS, la evaluación igual se guarda, solo que sin ubicación.
export function obtenerUbicacionActual(): Promise<UbicacionDispositivo | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (posicion) =>
        resolve({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precision_metros: posicion.coords.accuracy ?? null,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    )
  })
}
