export interface UbicacionDispositivo {
  latitud: number
  longitud: number
  precision_metros: number | null
}

export type MotivoSinUbicacion = 'sin_soporte' | 'permiso_denegado' | 'sin_senal' | 'tiempo_agotado'

export interface ResultadoUbicacion {
  ubicacion: UbicacionDispositivo | null
  motivo: MotivoSinUbicacion | null
}

export const MENSAJE_SIN_UBICACION: Record<MotivoSinUbicacion, string> = {
  sin_soporte: 'Este navegador no soporta ubicación.',
  permiso_denegado:
    'No se guardó la ubicación: este sitio no tiene permiso para usar el GPS. Actívalo en Ajustes del celular → la app o el navegador → Ubicación, y vuelve a intentar.',
  sin_senal: 'No se guardó la ubicación: el celular no pudo obtener señal GPS en este lugar.',
  tiempo_agotado: 'No se guardó la ubicación: tardó demasiado en obtener señal GPS. Intenta de nuevo.',
}

// Se usa al registrar una evaluación: una acción directa del usuario con
// la app abierta en pantalla (no es rastreo en segundo plano, que el
// navegador no permite). Nunca lanza error — sin permiso, sin soporte o
// sin señal GPS, la evaluación igual se guarda, solo que sin ubicación;
// el motivo se devuelve para poder avisarle al operario qué pasó.
export function obtenerUbicacionActual(): Promise<ResultadoUbicacion> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ubicacion: null, motivo: 'sin_soporte' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (posicion) =>
        resolve({
          ubicacion: {
            latitud: posicion.coords.latitude,
            longitud: posicion.coords.longitude,
            precision_metros: posicion.coords.accuracy ?? null,
          },
          motivo: null,
        }),
      (err) => {
        const motivo: MotivoSinUbicacion =
          err.code === err.PERMISSION_DENIED
            ? 'permiso_denegado'
            : err.code === err.TIMEOUT
              ? 'tiempo_agotado'
              : 'sin_senal'
        resolve({ ubicacion: null, motivo })
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    )
  })
}
