// Genera, como imagen PNG dibujada en <canvas> (mismo patrón que
// facturaCanastillaImagen.ts: nada de html2canvas ni dependencias nuevas),
// los dos cuadros de la pestaña "Cumplimiento semanal" tal como el usuario
// los compartía a mano desde Excel por WhatsApp: el cuadro de cajas 20kg
// cortadas día a día contra el plan de la semana, y el comparativo de ratio
// y merma de la semana anterior contra la actual.

const COLOR_TITULO_BG = '#d9e2c4'
const COLOR_TITULO_TEXTO = '#1f2937'
const COLOR_HEADER_BG = '#e7edd9'
const COLOR_BANDA = '#f3f6ec'
const COLOR_BORDE = '#9ca3af'
const COLOR_TEXTO = '#111827'
const COLOR_VERDE_BG = '#1e9f4c'
const COLOR_ROJO_BG = '#dc2626'
const COLOR_VERDE_TEXTO = '#15803d'
const COLOR_ROJO_TEXTO = '#dc2626'
const COLOR_GRUPO_BG = '#cbd5a8'

function fuente(ctx: CanvasRenderingContext2D, tamano: number, negrita = false) {
  ctx.font = `${negrita ? 'bold ' : ''}${tamano}px sans-serif`
}

function celda(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ancho: number,
  alto: number,
  opts: { texto: string; bg?: string; color?: string; negrita?: boolean; tamano?: number; alineacion?: CanvasTextAlign },
) {
  if (opts.bg) {
    ctx.fillStyle = opts.bg
    ctx.fillRect(x, y, ancho, alto)
  }
  ctx.strokeStyle = COLOR_BORDE
  ctx.lineWidth = 1
  ctx.strokeRect(x + 0.5, y + 0.5, ancho - 1, alto - 1)

  fuente(ctx, opts.tamano ?? 13, opts.negrita)
  ctx.fillStyle = opts.color ?? COLOR_TEXTO
  const alineacion = opts.alineacion ?? 'center'
  ctx.textAlign = alineacion
  ctx.textBaseline = 'middle'
  const tx = alineacion === 'left' ? x + 8 : alineacion === 'right' ? x + ancho - 8 : x + ancho / 2
  ctx.fillText(opts.texto, tx, y + alto / 2 + 1)
}

export interface FilaCumplimientoCajas {
  finca: string
  estimadas: number
  dias: number[] // mismo orden y largo que DatosCumplimientoCajas.diasLabels
  total: number
  cumplimiento: number | null
  faltante: number
  finalizado: boolean
}

export interface DatosCumplimientoCajas {
  semana: number
  anio: number
  // Lunes..Sábado siempre; con un "Domingo" al inicio cuando esa finca
  // registró corte el domingo anterior a este lunes con el número de esta
  // semana (el equipo a veces adelanta el domingo como si ya fuera de la
  // semana siguiente) — ver CumplimientoSemanalTab. `filas[].dias` y
  // `totalDias` tienen el mismo largo que `diasLabels`.
  diasLabels: string[]
  filas: FilaCumplimientoCajas[]
  totalEstimadas: number
  totalDias: number[]
  totalGeneral: number
}

const COL_FINCA = 150
const COL_EST = 100
const COL_DIA = 82
const COL_TOTAL = 90
const COL_PCT = 100
const COL_FALTANTE = 110
const COL_FINALIZO = 110
const ALTO_FILA = 26
const ALTO_HEADER = 40
const ALTO_TITULO = 46

function anchoTabla1(cantidadDias: number): number {
  return COL_FINCA + COL_EST + COL_DIA * cantidadDias + COL_TOTAL + COL_PCT + COL_FALTANTE + COL_FINALIZO
}

function dibujarTabla1(ctx: CanvasRenderingContext2D, datos: DatosCumplimientoCajas): number {
  const ancho = anchoTabla1(datos.diasLabels.length)
  let y = 0

  celda(ctx, 0, y, ancho, ALTO_TITULO, {
    texto: `Informe de cumplimiento de cajas de primera clase 20 kg - Semana ${datos.semana}/${datos.anio}`,
    bg: COLOR_TITULO_BG,
    color: COLOR_TITULO_TEXTO,
    negrita: true,
    tamano: 15,
  })
  y += ALTO_TITULO

  let x = 0
  const encabezados = [
    'Fincas',
    'Cajas 20kg\nestimadas',
    ...datos.diasLabels,
    'Total',
    '% cumpl.',
    'Faltante/\nexceso',
    '¿Finalizó\nsemana?',
  ]
  const anchos = [COL_FINCA, COL_EST, ...Array(datos.diasLabels.length).fill(COL_DIA), COL_TOTAL, COL_PCT, COL_FALTANTE, COL_FINALIZO]
  for (let i = 0; i < encabezados.length; i++) {
    const lineas = encabezados[i].split('\n')
    celda(ctx, x, y, anchos[i], ALTO_HEADER, { texto: '', bg: COLOR_HEADER_BG })
    fuente(ctx, 11, true)
    ctx.fillStyle = COLOR_TEXTO
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const inicioY = y + ALTO_HEADER / 2 - ((lineas.length - 1) * 12) / 2
    lineas.forEach((linea, li) => ctx.fillText(linea, x + anchos[i] / 2, inicioY + li * 12))
    x += anchos[i]
  }
  y += ALTO_HEADER

  datos.filas.forEach((fila, idx) => {
    x = 0
    const banda = idx % 2 === 1 ? COLOR_BANDA : '#ffffff'
    celda(ctx, x, y, COL_FINCA, ALTO_FILA, { texto: fila.finca, bg: banda, negrita: true, alineacion: 'left' })
    x += COL_FINCA
    celda(ctx, x, y, COL_EST, ALTO_FILA, { texto: fila.estimadas.toLocaleString('es', { maximumFractionDigits: 0 }), bg: banda })
    x += COL_EST
    for (const valor of fila.dias) {
      celda(ctx, x, y, COL_DIA, ALTO_FILA, { texto: valor > 0 ? valor.toLocaleString('es', { maximumFractionDigits: 0 }) : '', bg: banda })
      x += COL_DIA
    }
    celda(ctx, x, y, COL_TOTAL, ALTO_FILA, { texto: fila.total.toLocaleString('es', { maximumFractionDigits: 0 }), bg: banda, negrita: true })
    x += COL_TOTAL
    const cumplido = fila.cumplimiento !== null && fila.cumplimiento >= 99
    celda(ctx, x, y, COL_PCT, ALTO_FILA, {
      texto: fila.cumplimiento === null ? '—' : `${fila.cumplimiento.toFixed(0)}%`,
      bg: fila.cumplimiento === null ? banda : cumplido ? COLOR_VERDE_BG : COLOR_ROJO_BG,
      color: fila.cumplimiento === null ? COLOR_TEXTO : '#ffffff',
      negrita: true,
    })
    x += COL_PCT
    celda(ctx, x, y, COL_FALTANTE, ALTO_FILA, {
      texto:
        fila.faltante > 0
          ? `-${fila.faltante.toLocaleString('es', { maximumFractionDigits: 0 })}`
          : `+${(-fila.faltante).toLocaleString('es', { maximumFractionDigits: 0 })}`,
      bg: banda,
    })
    x += COL_FALTANTE
    celda(ctx, x, y, COL_FINALIZO, ALTO_FILA, { texto: fila.finalizado ? 'SI' : 'NO', bg: banda })
    y += ALTO_FILA
  })

  // Total general
  x = 0
  celda(ctx, x, y, COL_FINCA, ALTO_FILA, { texto: 'Total', bg: COLOR_GRUPO_BG, negrita: true, alineacion: 'left' })
  x += COL_FINCA
  celda(ctx, x, y, COL_EST, ALTO_FILA, {
    texto: datos.totalEstimadas.toLocaleString('es', { maximumFractionDigits: 0 }),
    bg: COLOR_GRUPO_BG,
    negrita: true,
  })
  x += COL_EST
  for (const valor of datos.totalDias) {
    celda(ctx, x, y, COL_DIA, ALTO_FILA, {
      texto: valor.toLocaleString('es', { maximumFractionDigits: 0 }),
      bg: COLOR_GRUPO_BG,
      negrita: true,
    })
    x += COL_DIA
  }
  celda(ctx, x, y, COL_TOTAL, ALTO_FILA, {
    texto: datos.totalGeneral.toLocaleString('es', { maximumFractionDigits: 0 }),
    bg: COLOR_GRUPO_BG,
    negrita: true,
  })
  x += COL_TOTAL
  const pctTotal = datos.totalEstimadas > 0 ? (datos.totalGeneral / datos.totalEstimadas) * 100 : null
  celda(ctx, x, y, COL_PCT, ALTO_FILA, {
    texto: pctTotal === null ? '—' : `${pctTotal.toFixed(0)}%`,
    bg: pctTotal === null ? COLOR_GRUPO_BG : pctTotal >= 99 ? COLOR_VERDE_BG : COLOR_ROJO_BG,
    color: pctTotal === null ? COLOR_TEXTO : '#ffffff',
    negrita: true,
  })
  x += COL_PCT
  const faltanteTotal = datos.totalEstimadas - datos.totalGeneral
  celda(ctx, x, y, COL_FALTANTE, ALTO_FILA, {
    texto:
      faltanteTotal > 0
        ? `-${faltanteTotal.toLocaleString('es', { maximumFractionDigits: 0 })}`
        : `+${(-faltanteTotal).toLocaleString('es', { maximumFractionDigits: 0 })}`,
    bg: COLOR_GRUPO_BG,
    negrita: true,
  })
  x += COL_FALTANTE
  celda(ctx, x, y, COL_FINALIZO, ALTO_FILA, { texto: '—', bg: COLOR_GRUPO_BG })
  y += ALTO_FILA

  return y
}

export async function generarImagenCumplimientoCajas(datos: DatosCumplimientoCajas): Promise<File> {
  const ancho = anchoTabla1(datos.diasLabels.length)
  const alto = ALTO_TITULO + ALTO_HEADER + (datos.filas.length + 1) * ALTO_FILA + 1
  const canvas = document.createElement('canvas')
  canvas.width = ancho
  canvas.height = alto
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ancho, alto)
  dibujarTabla1(ctx, datos)

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen.'))
        return
      }
      resolve(new File([blob], `cumplimiento-cajas-semana-${datos.semana}-${datos.anio}.png`, { type: 'image/png' }))
    }, 'image/png')
  })
}

export interface FilaRatioMerma {
  etiqueta: string
  esGrupo: boolean
  ratioAnterior: number | null
  ratioActual: number | null
  mermaAnterior: number | null
  mermaActual: number | null
}

export interface DatosComparativoRatioMerma {
  semanaAnterior: number
  semanaActual: number
  filas: FilaRatioMerma[]
}

const COL_RM_FINCA = 150
const COL_RM_VALOR = 110
const ALTO_SUBTITULO = 30
const SEPARACION_TABLAS = 24

/** Flecha (▲ mejor, ▼ peor) y color de un valor frente al de la otra
 * semana — en Ratio más alto es mejor, en Merma más bajo es mejor
 * (`mayorEsMejor` lo decide quien llama). Sin flecha ni color si falta
 * alguno de los dos valores o están empatados. */
function flechaYColor(valor: number | null, otro: number | null, mayorEsMejor: boolean): { flecha: string; color: string } {
  if (valor === null || otro === null || valor === otro) return { flecha: '', color: COLOR_TEXTO }
  const esMejor = mayorEsMejor ? valor > otro : valor < otro
  return { flecha: esMejor ? '▲ ' : '▼ ', color: esMejor ? COLOR_VERDE_TEXTO : COLOR_ROJO_TEXTO }
}

function dibujarSubtabla(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  titulo: string,
  colAnteriorLabel: string,
  colActualLabel: string,
  filas: FilaRatioMerma[],
  valorDe: (f: FilaRatioMerma) => { anterior: number | null; actual: number | null },
  opts: { porcentaje: boolean; mayorEsMejor: boolean },
): number {
  const ancho = COL_RM_FINCA + COL_RM_VALOR * 2
  let y = y0
  celda(ctx, x0, y, ancho, ALTO_SUBTITULO, { texto: titulo, bg: COLOR_TITULO_BG, color: COLOR_TITULO_TEXTO, negrita: true, tamano: 13 })
  y += ALTO_SUBTITULO

  celda(ctx, x0, y, COL_RM_FINCA, ALTO_HEADER, { texto: 'Finca', bg: COLOR_HEADER_BG, negrita: true, alineacion: 'left', tamano: 12 })
  celda(ctx, x0 + COL_RM_FINCA, y, COL_RM_VALOR, ALTO_HEADER, { texto: colAnteriorLabel, bg: COLOR_HEADER_BG, negrita: true, tamano: 12 })
  celda(ctx, x0 + COL_RM_FINCA + COL_RM_VALOR, y, COL_RM_VALOR, ALTO_HEADER, {
    texto: colActualLabel,
    bg: COLOR_HEADER_BG,
    negrita: true,
    tamano: 12,
  })
  y += ALTO_HEADER

  filas.forEach((fila, idx) => {
    const { anterior, actual } = valorDe(fila)
    const bg = fila.esGrupo ? COLOR_GRUPO_BG : idx % 2 === 1 ? COLOR_BANDA : '#ffffff'
    celda(ctx, x0, y, COL_RM_FINCA, ALTO_FILA, { texto: fila.etiqueta, bg, negrita: fila.esGrupo, alineacion: 'left' })
    const fAnterior = flechaYColor(anterior, actual, opts.mayorEsMejor)
    const fActual = flechaYColor(actual, anterior, opts.mayorEsMejor)
    const formato = (v: number | null) => (v === null ? '—' : opts.porcentaje ? `${v.toFixed(2)}%` : v.toFixed(2))
    celda(ctx, x0 + COL_RM_FINCA, y, COL_RM_VALOR, ALTO_FILA, {
      texto: `${fAnterior.flecha}${formato(anterior)}`,
      bg,
      color: fAnterior.color,
      negrita: fila.esGrupo,
    })
    celda(ctx, x0 + COL_RM_FINCA + COL_RM_VALOR, y, COL_RM_VALOR, ALTO_FILA, {
      texto: `${fActual.flecha}${formato(actual)}`,
      bg,
      color: fActual.color,
      negrita: fila.esGrupo,
    })
    y += ALTO_FILA
  })

  return y
}

export async function generarImagenComparativoRatioMerma(datos: DatosComparativoRatioMerma): Promise<File> {
  const anchoSub = COL_RM_FINCA + COL_RM_VALOR * 2
  const ancho = anchoSub * 2 + SEPARACION_TABLAS
  const altoContenido = ALTO_SUBTITULO + ALTO_HEADER + datos.filas.length * ALTO_FILA
  const canvas = document.createElement('canvas')
  canvas.width = ancho
  canvas.height = altoContenido
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, ancho, altoContenido)

  dibujarSubtabla(
    ctx,
    0,
    0,
    'Comparativo ratio semana anterior vs actual',
    `Ratio Sem ${datos.semanaAnterior}`,
    `Ratio Sem ${datos.semanaActual}`,
    datos.filas,
    (f) => ({ anterior: f.ratioAnterior, actual: f.ratioActual }),
    { porcentaje: false, mayorEsMejor: true },
  )
  dibujarSubtabla(
    ctx,
    anchoSub + SEPARACION_TABLAS,
    0,
    'Comparativo de merma semana anterior vs actual',
    `Merma Sem ${datos.semanaAnterior}`,
    `Merma Sem ${datos.semanaActual}`,
    datos.filas,
    (f) => ({ anterior: f.mermaAnterior, actual: f.mermaActual }),
    { porcentaje: true, mayorEsMejor: false },
  )

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('No se pudo generar la imagen.'))
        return
      }
      resolve(
        new File([blob], `comparativo-ratio-merma-semana-${datos.semanaActual}.png`, { type: 'image/png' }),
      )
    }, 'image/png')
  })
}
