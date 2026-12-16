export function getIsoWeek(dateStr: string): number {
  const date = new Date(dateStr + 'T00:00:00')
  const day = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - day + 3)
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4))
  const firstDay = (firstThursday.getUTCDay() + 6) % 7
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDay + 3)
  return 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000))
}

/** Año ISO al que pertenece la fecha (puede ser distinto del año calendario en los primeros/últimos días). */
export function getIsoYear(dateStr: string): number {
  const date = new Date(dateStr + 'T00:00:00Z')
  const day = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - day + 3)
  return date.getUTCFullYear()
}

/**
 * Año de una semana registrada para una fecha dada. Normalmente la semana es
 * la de la fecha misma o una cercana; si difiere mucho (p. ej. venta en la
 * semana 1 correspondiente a la 52), la semana cae en el año anterior o siguiente.
 */
export function anioDeSemana(fecha: string, semana: number): number {
  const anio = getIsoYear(fecha)
  const semanaFecha = getIsoWeek(fecha)
  if (semana - semanaFecha > 26) return anio - 1
  if (semanaFecha - semana > 26) return anio + 1
  return anio
}

/** Lunes de la semana ISO `semana` del año ISO `anio` (el 4 de enero siempre
 * cae en la semana 1, así que su lunes es el punto de partida). */
function lunesDeSemanaIso(anio: number, semana: number): Date {
  const enero4 = new Date(Date.UTC(anio, 0, 4))
  const diaEnero4 = (enero4.getUTCDay() + 6) % 7
  const lunesSemana1 = new Date(enero4)
  lunesSemana1.setUTCDate(enero4.getUTCDate() - diaEnero4)
  const lunes = new Date(lunesSemana1)
  lunes.setUTCDate(lunesSemana1.getUTCDate() + (semana - 1) * 7)
  return lunes
}

function formatoFecha(date: Date): string {
  const anio = date.getUTCFullYear()
  const mes = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dia = String(date.getUTCDate()).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

/** Cantidad de semanas ISO que tiene un año (52 o 53) — el 28 de diciembre
 * siempre cae en la última semana ISO de su propio año de calendario, así
 * que su número de semana es justo ese total. */
export function semanasEnAnioIso(anio: number): number {
  return getIsoWeek(`${anio}-12-28`)
}

/**
 * Inversa de `getIsoWeek`/`getIsoYear`: dado un año y semana ISO, y el índice
 * del día dentro de esa semana (Lunes=0 ... Domingo=6), devuelve la fecha de
 * calendario. Puede caer en el año de calendario anterior o siguiente cerca
 * de los bordes de año (p. ej. el lunes de la semana 1 de un año puede ser
 * en diciembre del año de calendario previo) — eso es correcto, es lo mismo
 * que hace `getIsoYear` al revés.
 */
export function fechaDeSemanaIso(anio: number, semana: number, diaIndiceIso: number): string {
  const fecha = lunesDeSemanaIso(anio, semana)
  fecha.setUTCDate(fecha.getUTCDate() + diaIndiceIso)
  return formatoFecha(fecha)
}

/** La semana ISO inmediatamente anterior a (anio, semana), cruzando de año
 * cuando toca (la semana 1 de un año viene de la última semana ISO —52 o
 * 53— del año anterior). */
export function semanaAnterior(anio: number, semana: number): { anio: number; semana: number } {
  if (semana > 1) return { anio, semana: semana - 1 }
  return { anio: anio - 1, semana: semanasEnAnioIso(anio - 1) }
}
