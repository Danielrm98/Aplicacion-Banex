// Detección de "novedades": un valor de una finca que salió muy alto o muy
// bajo frente a lo que esa MISMA finca viene mostrando en sus semanas
// recientes (no contra un límite fijo igual para todas). Lógica pura, sin
// hooks, para poder ajustarla o probarla aparte de la página.

// Cuántas semanas válidas anteriores se usan como "lo normal" de la finca.
const VENTANA_SEMANAS = 8
// Con menos de estas semanas válidas no se evalúa (histórico insuficiente).
const MIN_SEMANAS = 4
// Umbral en desviaciones estándar para considerar el valor atípico.
const UMBRAL_DESVIACIONES = 1.5
// Además del umbral estadístico, el valor debe diferir del promedio en al
// menos este porcentaje relativo — evita marcar diferencias minúsculas en
// una finca muy estable (σ casi cero) como si fueran una novedad.
const MIN_DESVIACION_RELATIVA = 0.1

export interface Novedad {
  metrica: string
  mensaje: string
  direccion: 'alto' | 'bajo'
}

function promedio(valores: number[]): number {
  return valores.reduce((s, v) => s + v, 0) / valores.length
}

function desviacionEstandar(valores: number[], media: number): number {
  const varianza = valores.reduce((s, v) => s + (v - media) ** 2, 0) / valores.length
  return Math.sqrt(varianza)
}

/**
 * `historico` debe venir ya filtrado a valores válidos y ordenado
 * cronológicamente (de más viejo a más nuevo), SIN incluir la semana
 * evaluada. Se usan como máximo las últimas VENTANA_SEMANAS; con menos de
 * MIN_SEMANAS no se evalúa (retorna null).
 */
export function detectarNovedad(
  metrica: string,
  valorActual: number,
  historico: number[],
  formato: (n: number) => string,
): Novedad | null {
  const recientes = historico.slice(-VENTANA_SEMANAS)
  if (recientes.length < MIN_SEMANAS) return null

  const media = promedio(recientes)
  const sigma = desviacionEstandar(recientes, media)
  const diferencia = Math.abs(valorActual - media)
  const diferenciaRelativa = media !== 0 ? diferencia / Math.abs(media) : diferencia > 0 ? Infinity : 0

  // Con σ=0 (finca totalmente estable en sus últimas semanas) el umbral de
  // desviaciones se cumple con cualquier diferencia > 0; la condición de
  // diferencia relativa es la que de verdad filtra el ruido en ese caso.
  if (diferencia <= UMBRAL_DESVIACIONES * sigma || diferenciaRelativa <= MIN_DESVIACION_RELATIVA) {
    return null
  }

  const direccion: 'alto' | 'bajo' = valorActual > media ? 'alto' : 'bajo'
  return {
    metrica,
    direccion,
    mensaje: `${metrica} muy ${direccion === 'alto' ? 'alto' : 'bajo'} esta semana: ${formato(valorActual)} (promedio reciente ${formato(media)} ± ${formato(sigma)})`,
  }
}
