import ExcelJS from 'exceljs'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { resumenPorDiaFinca, type FilaCompleta, type FilaProduccion, type ResumenDiaFinca } from './aggregations'
import type { Produccion } from '../types/produccion'
import type { Finca } from '../types/finca'
import type { VentaCanastilla } from '../types/ventaCanastilla'
import type { TransporteUnidad } from '../types/transporteUnidad'
import { diaSemana } from './diaSemana'
import { posicionFinca } from './ordenFincas'
import { anioDeSemana, getIsoWeek, getIsoYear } from './isoWeek'
import { ESTILO_CINTA, type ColorCinta } from './cintaEmbolse'
import { RAZONES_RECHAZO } from '../types/barcadillaViaje'

function nombreCinta(color: ColorCinta): string {
  return color.charAt(0) + color.slice(1).toLowerCase()
}

/** Quita el "#" de un color hex para el formato ARGB (con alfa fijo FF) que espera ExcelJS. */
function argbDe(colorHex: string): string {
  return `FF${colorHex.replace('#', '').toUpperCase()}`
}

/** Hex "#rrggbb" al array [r,g,b] (0-255) que esperan los estilos de jsPDF/autoTable. */
function rgbDeHex(colorHex: string): [number, number, number] {
  const limpio = colorHex.replace('#', '')
  return [parseInt(limpio.slice(0, 2), 16), parseInt(limpio.slice(2, 4), 16), parseInt(limpio.slice(4, 6), 16)]
}

const columns: { header: string; key: keyof FilaProduccion; width?: number }[] = [
  { header: 'Fecha', key: 'fecha', width: 14 },
  { header: 'Semana', key: 'semana', width: 10 },
  { header: 'Finca', key: 'finca', width: 24 },
  { header: 'Referencia', key: 'referencia', width: 20 },
  { header: 'Peso neto (kg)', key: 'peso_neto_kg', width: 16 },
  { header: 'Cajas', key: 'cantidad_cajas', width: 10 },
  { header: 'Cajas 20kg', key: 'cajas_20kg', width: 12 },
]

// Aplica filtro en el encabezado y deja fijas la fila 1 y las columnas hasta
// donde se muestra la finca, para que se mantengan visibles al desplazarse.
function fijarEncabezadoYFiltro(sheet: ExcelJS.Worksheet, columnas: { header: string }[]) {
  const indiceFinca = columnas.findIndex((c) => c.header === 'Finca') + 1
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } }
  sheet.views = [{ state: 'frozen', xSplit: indiceFinca, ySplit: 1 }]
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export async function exportToExcel(filas: FilaProduccion[], filename = 'produccion_banano.xlsx') {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Producción')

  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key as string, width: c.width }))
  sheet.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheet, columns)

  for (const f of filas) {
    sheet.addRow(f)
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

// Desde "Racimos cosechados" hasta "Notas" se quitó porque esa información
// ya aparece igual en el libro "Resumen por día y finca" (queda repetida).
const columnasCompletas: { header: string; key: keyof FilaCompleta; width?: number }[] = [
  { header: 'Fecha', key: 'fecha', width: 14 },
  { header: 'Día', key: 'dia', width: 12 },
  { header: 'Semana', key: 'semana', width: 10 },
  { header: 'Finca', key: 'finca', width: 22 },
  { header: 'Hora finalización', key: 'horaFinalizacion', width: 14 },
  { header: 'Referencia', key: 'referencia', width: 18 },
  { header: 'Cajas', key: 'cantidadCajas', width: 10 },
  { header: 'Peso neto (kg)', key: 'pesoNetoKg', width: 14 },
  { header: 'Cajas 20kg', key: 'cajas20kg', width: 12 },
]

const columnasResumen: { header: string; key: keyof ResumenDiaFinca; width?: number }[] = [
  { header: 'Fecha', key: 'fecha', width: 14 },
  { header: 'Día', key: 'dia', width: 12 },
  { header: 'Semana', key: 'semana', width: 10 },
  { header: 'Finca', key: 'finca', width: 22 },
  { header: 'Hora finalización', key: 'horaFinalizacion', width: 14 },
  { header: 'Racimos S7', key: 'racimosSemana7', width: 12 },
  { header: 'Racimos S8', key: 'racimosSemana8', width: 12 },
  { header: 'Racimos S9', key: 'racimosSemana9', width: 12 },
  { header: 'Racimos S10', key: 'racimosSemana10', width: 12 },
  { header: 'Racimos S11', key: 'racimosSemana11', width: 12 },
  { header: 'Racimos S12', key: 'racimosSemana12', width: 12 },
  { header: 'Racimos cosechados', key: 'racimosCosechados', width: 16 },
  { header: 'Racimos recusados', key: 'racimosRecusados', width: 16 },
  { header: 'Racimos procesados', key: 'racimosProcesados', width: 16 },
  { header: 'Calibración promedio', key: 'gradoPromedio', width: 18 },
  { header: 'Promedio de manos', key: 'promedioManos', width: 16 },
  { header: 'Canastillas', key: 'canastillas', width: 12 },
  { header: 'Kilos canastillas', key: 'kilosCanastillas', width: 16 },
  { header: 'Fruta no vendida', key: 'frutaNoVendida', width: 16 },
  { header: 'Kilos fruta no vendida', key: 'kilosFrutaNoVendida', width: 18 },
  { header: 'Peso neto racimo (kg)', key: 'pesoNetoRacimo', width: 18 },
  { header: 'Ratio', key: 'ratio', width: 10 },
  { header: 'Merma (%)', key: 'merma', width: 12 },
  { header: 'Transporte', key: 'transporte', width: 30 },
  { header: 'Notas', key: 'notas', width: 24 },
]

// En el Excel, "Miércoles" y "Sábado" van sin tilde (a pedido); el resto de
// la app conserva la ortografía normal.
function diaSinTilde(dia: string): string {
  return dia.replace('Miércoles', 'Miercoles').replace('Sábado', 'Sabado')
}

// "18:00:00" -> "18:00", "06:00:00" -> "6:00" (sin segundos ni cero a la
// izquierda en la hora).
function horaCorta(hora: string | null): string {
  if (!hora) return ''
  const [h, m] = hora.split(':')
  return `${Number(h)}:${m}`
}

function agregarHojaTransporte(workbook: ExcelJS.Workbook, registros: Produccion[]) {
  const registrosOrdenados = [...registros].sort((a, b) => {
    const porFecha = a.fecha.localeCompare(b.fecha)
    return porFecha !== 0 ? porFecha : posicionFinca(a.finca) - posicionFinca(b.finca)
  })

  const maxUnidades = registrosOrdenados.reduce((max, r) => Math.max(max, r.transportes.length), 0)

  const columnasTransporte: { header: string; key: string; width?: number }[] = [
    { header: 'Año', key: 'anio', width: 8 },
    { header: 'Semana', key: 'semana', width: 10 },
    { header: 'Día', key: 'dia', width: 12 },
    { header: 'Finca', key: 'finca', width: 20 },
    { header: 'Terminación de proceso', key: 'terminacion', width: 18 },
  ]
  for (let i = 1; i <= maxUnidades; i++) {
    columnasTransporte.push({ header: `Llegada unidad #${i}`, key: `llegada${i}`, width: 14 })
    columnasTransporte.push({ header: `Salida unidad #${i}`, key: `salida${i}`, width: 14 })
  }

  const sheet = workbook.addWorksheet('Transporte')
  sheet.columns = columnasTransporte.map((c) => ({ header: c.header, key: c.key, width: c.width }))

  for (const r of registrosOrdenados) {
    const fila: Record<string, string | number> = {
      anio: Number(r.fecha.slice(0, 4)),
      semana: r.semana,
      dia: diaSinTilde(diaSemana(r.fecha)).toUpperCase(),
      finca: r.finca,
      terminacion: horaCorta(r.hora_finalizacion),
    }
    const unidadesOrdenadas = [...r.transportes].sort((a, b) =>
      (a.hora_llegada ?? '99:99').localeCompare(b.hora_llegada ?? '99:99'),
    )
    unidadesOrdenadas.forEach((t, i) => {
      fila[`llegada${i + 1}`] = horaCorta(t.hora_llegada)
      fila[`salida${i + 1}`] = horaCorta(t.hora_salida)
    })
    sheet.addRow(fila)
  }

  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
  })
  fijarEncabezadoYFiltro(sheet, columnasTransporte)
}

export async function exportFilaCompletaToExcel(
  filas: FilaCompleta[],
  resumenes: ResumenDiaFinca[],
  registros: Produccion[],
  ventas: VentaParaExcel[],
  filename = 'reportes_banano.xlsx',
) {
  // Del más antiguo al más reciente, para que los registros nuevos se vayan
  // agregando hacia abajo y no arriba de los días anteriores; dentro de un
  // mismo día, siempre en el orden de finca fijo (sin importar el orden en
  // que se hayan registrado desde la aplicación).
  const resumenesOrdenados = [...resumenes]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca))
    .map((r) => ({ ...r, dia: diaSinTilde(r.dia) }))
  const filasOrdenadas = [...filas]
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca))
    .map((f) => ({ ...f, dia: diaSinTilde(f.dia) }))

  const workbook = new ExcelJS.Workbook()

  const sheetResumen = workbook.addWorksheet('Resumen por día y finca')
  sheetResumen.columns = columnasResumen.map((c) => ({ header: c.header, key: c.key as string, width: c.width }))
  sheetResumen.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheetResumen, columnasResumen)
  for (const r of resumenesOrdenados) {
    sheetResumen.addRow({
      ...r,
      ratio: r.ratio !== null ? Number(r.ratio.toFixed(2)) : '',
      merma: r.merma !== null ? Number(r.merma.toFixed(1)) : '',
      pesoNetoRacimo: r.pesoNetoRacimo !== null ? Number(r.pesoNetoRacimo.toFixed(2)) : '',
      gradoPromedio: r.gradoPromedio !== null ? Number(r.gradoPromedio.toFixed(1)) : '',
      promedioManos: r.promedioManos !== null ? Number(r.promedioManos.toFixed(1)) : '',
    })
  }

  const sheet = workbook.addWorksheet('Reportes')
  sheet.columns = columnasCompletas.map((c) => ({ header: c.header, key: c.key as string, width: c.width }))
  sheet.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheet, columnasCompletas)

  for (const f of filasOrdenadas) {
    sheet.addRow(f)
  }

  agregarHojaTransporte(workbook, registros)
  agregarHojaVentas(workbook, ventas)

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

interface FilaBanasanDetalle {
  grupo: string
  semana: number
  diaCorte: string
  finca: string
  referencia: string
  cantidad: number
}

const columnasBanasanDetalle: { header: string; key: keyof FilaBanasanDetalle; width?: number }[] = [
  { header: 'Grupo', key: 'grupo', width: 20 },
  { header: 'Sema', key: 'semana', width: 8 },
  { header: 'Dia Corte', key: 'diaCorte', width: 12 },
  { header: 'Finca', key: 'finca', width: 20 },
  { header: 'Referencia', key: 'referencia', width: 20 },
  { header: 'Cantidad', key: 'cantidad', width: 12 },
]

interface FilaBanasanResumen {
  grupo: string
  semana: number
  diaCorte: string
  finca: string
  racimosSemana7: number
  racimosSemana8: number
  racimosSemana9: number
  racimosSemana10: number
  racimosSemana11: number
  racimosSemana12: number
  areaRecorridaAcumulada: number
  pesoNetoRacimo: number | ''
  racimosRecusados: number
  ratio: number | ''
  merma: number | ''
}

const columnasBanasanResumen: { header: string; key: keyof FilaBanasanResumen; width?: number }[] = [
  { header: 'Grupo', key: 'grupo', width: 20 },
  { header: 'Semana', key: 'semana', width: 10 },
  { header: 'Dia Corte', key: 'diaCorte', width: 12 },
  { header: 'Finca', key: 'finca', width: 20 },
  { header: 'Racimos S7', key: 'racimosSemana7', width: 12 },
  { header: 'Racimos S8', key: 'racimosSemana8', width: 12 },
  { header: 'Racimos S9', key: 'racimosSemana9', width: 12 },
  { header: 'Racimos S10', key: 'racimosSemana10', width: 12 },
  { header: 'Racimos S11', key: 'racimosSemana11', width: 12 },
  { header: 'Racimos S12', key: 'racimosSemana12', width: 12 },
  { header: 'Área recorrida acumulada (ha)', key: 'areaRecorridaAcumulada', width: 22 },
  { header: 'Peso neto de racimo (kg)', key: 'pesoNetoRacimo', width: 18 },
  { header: 'Racimos recusados', key: 'racimosRecusados', width: 16 },
  { header: 'Ratio de corte', key: 'ratio', width: 12 },
  { header: 'Merma de corte (%)', key: 'merma', width: 16 },
]

// Acumulado del área recorrida dentro de la misma semana (año + número de
// semana), sumando día a día hasta el registro en cuestión — igual que el
// acumulado que ya se muestra en el formulario de registro.
function areaAcumuladaPorRegistro(registros: Produccion[]): Map<string, number> {
  const porFincaSemana = new Map<string, Produccion[]>()
  for (const r of registros) {
    const clave = `${r.finca}::${r.fecha.slice(0, 4)}::${r.semana}`
    const lista = porFincaSemana.get(clave) ?? []
    lista.push(r)
    porFincaSemana.set(clave, lista)
  }

  const acumulado = new Map<string, number>()
  for (const lista of porFincaSemana.values()) {
    const ordenada = [...lista].sort((a, b) => a.fecha.localeCompare(b.fecha))
    let suma = 0
    for (const r of ordenada) {
      suma += r.area_recorrida ?? 0
      acumulado.set(r.id, suma)
    }
  }
  return acumulado
}

export async function exportBanasanToExcel(registros: Produccion[], fincas: Finca[], filename = 'excel_banasan.xlsx') {
  const empresaPorFinca = new Map(fincas.map((f) => [f.nombre, f.empresa ?? '']))
  const ordenados = registros
    .filter((r) => empresaPorFinca.has(r.finca))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca))

  const areaAcumulada = areaAcumuladaPorRegistro(ordenados)
  const resumenes = resumenPorDiaFinca(ordenados)

  const workbook = new ExcelJS.Workbook()

  const sheetDetalle = workbook.addWorksheet('Producción diaria')
  sheetDetalle.columns = columnasBanasanDetalle.map((c) => ({ header: c.header, key: c.key as string, width: c.width }))
  sheetDetalle.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheetDetalle, columnasBanasanDetalle)

  for (const r of ordenados) {
    const grupo = empresaPorFinca.get(r.finca) ?? ''
    const diaCorte = diaSinTilde(diaSemana(r.fecha)).toUpperCase()
    for (const item of r.items) {
      sheetDetalle.addRow({
        grupo,
        semana: r.semana,
        diaCorte,
        finca: r.finca,
        referencia: item.referencia,
        cantidad: item.cantidad_cajas,
      })
    }
  }

  const sheetResumen = workbook.addWorksheet('Resumen de corte')
  sheetResumen.columns = columnasBanasanResumen.map((c) => ({ header: c.header, key: c.key as string, width: c.width }))
  sheetResumen.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheetResumen, columnasBanasanResumen)

  ordenados.forEach((r, i) => {
    const resumen = resumenes[i]
    sheetResumen.addRow({
      grupo: empresaPorFinca.get(r.finca) ?? '',
      semana: r.semana,
      diaCorte: diaSinTilde(resumen.dia).toUpperCase(),
      finca: r.finca,
      racimosSemana7: resumen.racimosSemana7,
      racimosSemana8: resumen.racimosSemana8,
      racimosSemana9: resumen.racimosSemana9,
      racimosSemana10: resumen.racimosSemana10,
      racimosSemana11: resumen.racimosSemana11,
      racimosSemana12: resumen.racimosSemana12,
      areaRecorridaAcumulada: areaAcumulada.get(r.id) ?? 0,
      pesoNetoRacimo: resumen.pesoNetoRacimo !== null ? Number(resumen.pesoNetoRacimo.toFixed(2)) : '',
      racimosRecusados: resumen.racimosRecusados,
      ratio: resumen.ratio !== null ? Number(resumen.ratio.toFixed(2)) : '',
      merma: resumen.merma !== null ? Number(resumen.merma.toFixed(1)) : '',
    })
  })

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

const columnasVentas: { header: string; key: string; width?: number }[] = [
  { header: 'Año', key: 'anio', width: 8 },
  { header: 'Fecha de venta', key: 'fecha', width: 14 },
  { header: 'Día', key: 'dia', width: 12 },
  { header: 'Semana', key: 'semana', width: 10 },
  { header: 'Finca', key: 'finca', width: 22 },
  { header: 'Vendidas por proceso', key: 'vendidas', width: 18 },
  { header: 'Obsequios entregados', key: 'obsequio', width: 18 },
  { header: 'Canastillas por repique', key: 'repique', width: 20 },
  { header: 'Total vendidas (proceso + repique)', key: 'total', width: 26 },
]

/** Libro aparte de las salidas de canastillas: no depende de si la finca salió a proceso ese día. */
type VentaParaExcel = Pick<VentaCanastilla, 'fecha' | 'semana' | 'finca' | 'cantidad' | 'cantidad_obsequio' | 'cantidad_repique'>

function agregarHojaVentas(workbook: ExcelJS.Workbook, ventas: VentaParaExcel[]) {
  const ordenadas = [...ventas].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca),
  )

  const sheet = workbook.addWorksheet('VENTAS DE CANASTILLAS')
  sheet.columns = columnasVentas.map((c) => ({ header: c.header, key: c.key, width: c.width }))
  sheet.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheet, columnasVentas)

  for (const v of ordenadas) {
    const repique = v.cantidad_repique ?? 0
    const fila = sheet.addRow({
      anio: anioDeSemana(v.fecha, v.semana),
      fecha: v.fecha,
      dia: diaSinTilde(diaSemana(v.fecha)),
      semana: v.semana,
      finca: v.finca,
      vendidas: v.cantidad,
      obsequio: v.cantidad_obsequio ?? 0,
      repique,
    })
    // Fórmula viva: si se corrige una cifra en el Excel, el total se recalcula solo.
    fila.getCell('total').value = {
      formula: `F${fila.number}+H${fila.number}`,
      result: v.cantidad + repique,
    }
  }
}

interface FilaExportEmbolse {
  lote: string
  hectareas: number | null
  lunes: number
  martes: number
  miercoles: number
  primera: number
  jueves: number
  viernes: number
  sabado: number
  segunda: number
  total: number
  bllPorHas: number | null
  debunching: number
}

const columnasEmbolse: { header: string; key: keyof FilaExportEmbolse; width?: number }[] = [
  { header: 'Lote', key: 'lote', width: 14 },
  { header: 'Has', key: 'hectareas', width: 10 },
  { header: 'Lunes', key: 'lunes', width: 10 },
  { header: 'Martes', key: 'martes', width: 10 },
  { header: 'Miércoles', key: 'miercoles', width: 10 },
  { header: '1ra VTA', key: 'primera', width: 10 },
  { header: 'Jueves', key: 'jueves', width: 10 },
  { header: 'Viernes', key: 'viernes', width: 10 },
  { header: 'Sábado', key: 'sabado', width: 10 },
  { header: '2da VTA', key: 'segunda', width: 10 },
  { header: 'Total', key: 'total', width: 10 },
  { header: 'BLL/HAS', key: 'bllPorHas', width: 10 },
  { header: 'Debunching', key: 'debunching', width: 12 },
]

export async function exportEmbolseToExcel(
  params: {
    finca: string
    semana: number
    anio: number
    semanaRegistro: number
    anioRegistro: number
    colorCinta: ColorCinta
    filas: FilaExportEmbolse[]
    totales: Omit<FilaExportEmbolse, 'lote'>
  },
  filename = 'embolse.xlsx',
) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Embolse')

  sheet.mergeCells(1, 1, 1, columnasEmbolse.length - 2)
  sheet.getCell(1, 1).value = `${params.finca} · Semana ${params.semana}/${params.anio}`
  sheet.getCell(1, 1).font = { bold: true, size: 12 }

  // Celda con el color real de la cinta (igual al badge que se ve en la app).
  const estiloCinta = ESTILO_CINTA[params.colorCinta]
  sheet.mergeCells(1, columnasEmbolse.length - 1, 1, columnasEmbolse.length)
  const celdaCinta = sheet.getCell(1, columnasEmbolse.length - 1)
  celdaCinta.value = `Cinta ${nombreCinta(params.colorCinta)} (semana ${params.semanaRegistro}/${params.anioRegistro})`
  celdaCinta.font = { bold: true, color: { argb: argbDe(estiloCinta.texto) } }
  celdaCinta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbDe(estiloCinta.bg) } }
  celdaCinta.alignment = { horizontal: 'center', vertical: 'middle' }

  sheet.addRow([])

  sheet.columns = columnasEmbolse.map((c) => ({ key: c.key as string, width: c.width }))
  const filaEncabezado = sheet.addRow(columnasEmbolse.map((c) => c.header))
  filaEncabezado.font = { bold: true }

  for (const f of params.filas) {
    sheet.addRow(columnasEmbolse.map((c) => f[c.key] ?? ''))
  }

  const filaTotal = sheet.addRow(
    columnasEmbolse.map((c) => (c.key === 'lote' ? 'TOTAL' : (params.totales[c.key as keyof typeof params.totales] ?? ''))),
  )
  filaTotal.font = { bold: true }

  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: columnasEmbolse.length } }
  sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }]

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

interface FilaExportRepique {
  lote: string
  valoresPorEdad: number[]
  paridas: number
  sinParir: number
  sinIdentificar: number
  totalPlantas: number
  totalLote: number
}

export async function exportRepiqueToExcel(
  params: {
    finca: string
    semana: number
    anio: number
    columnas: { edad: number; semanaEmbolse: number; anioEmbolse: number; color: ColorCinta }[]
    filas: FilaExportRepique[]
    totales: Omit<FilaExportRepique, 'lote'>
  },
  filename = 'repique.xlsx',
) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Repique')

  const totalColumnas = 1 + params.columnas.length + 4
  sheet.mergeCells(1, 1, 1, totalColumnas)
  sheet.getCell(1, 1).value = `${params.finca} · Semana ${params.semana}/${params.anio}`
  sheet.getCell(1, 1).font = { bold: true, size: 12 }
  sheet.addRow([])

  const encabezados = [
    'Lote',
    ...params.columnas.map((c) => `Edad ${c.edad} (${nombreCinta(c.color)})`),
    'Plantas paridas',
    'Plantas sin parir',
    'Sin identificar',
    'Total plantas',
    'Total lote',
  ]
  sheet.getColumn(1).width = 16
  for (let i = 2; i <= encabezados.length; i++) sheet.getColumn(i).width = 20
  const filaEncabezado = sheet.addRow(encabezados)
  filaEncabezado.font = { bold: true }

  // Pinta cada encabezado "Edad N" con el color real de esa cinta, igual al
  // badge que se ve en la app.
  params.columnas.forEach((c, i) => {
    const estilo = ESTILO_CINTA[c.color]
    const celda = filaEncabezado.getCell(2 + i)
    celda.font = { bold: true, color: { argb: argbDe(estilo.texto) } }
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbDe(estilo.bg) } }
    celda.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  })

  for (const f of params.filas) {
    sheet.addRow([f.lote, ...f.valoresPorEdad, f.paridas, f.sinParir, f.sinIdentificar, f.totalPlantas, f.totalLote])
  }

  const filaTotal = sheet.addRow([
    'TOTAL',
    ...params.totales.valoresPorEdad,
    params.totales.paridas,
    params.totales.sinParir,
    params.totales.sinIdentificar,
    params.totales.totalPlantas,
    params.totales.totalLote,
  ])
  filaTotal.font = { bold: true }

  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: encabezados.length } }
  sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 3 }]

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

const columnasBaseTransporteUnidades = [
  { header: 'Año', key: 'anio', width: 10 },
  { header: 'Semana', key: 'semana', width: 12 },
  { header: 'Día', key: 'dia', width: 14 },
  { header: 'Finca', key: 'finca', width: 22 },
]

/** Una fila por finca/fecha, con cada unidad planificada ese día en su
 * propia pareja de columnas (llegada/salida), en el orden en que llegaron
 * (no por número de unidad: si una unidad repitió viaje ese día, cada viaje
 * cae en su propia columna igual que una unidad distinta) — mismo esquema
 * que ya usa `agregarHojaTransporte` para el transporte capturado en el
 * formulario diario de Registrar, aplicado ahora al menú "Transporte". */
export async function exportTransporteUnidadesToExcel(filas: TransporteUnidad[], filename = 'transporte.xlsx') {
  const porFincaFecha = new Map<string, TransporteUnidad[]>()
  for (const f of filas) {
    const clave = `${f.finca}::${f.fecha}`
    const lista = porFincaFecha.get(clave) ?? []
    lista.push(f)
    porFincaFecha.set(clave, lista)
  }

  const grupos = [...porFincaFecha.entries()]
    .map(([clave, lista]) => {
      const [finca, fecha] = clave.split('::')
      return {
        finca,
        fecha,
        lista: [...lista].sort((a, b) => (a.hora_llegada ?? '99:99:99').localeCompare(b.hora_llegada ?? '99:99:99')),
      }
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca))

  const maxUnidades = grupos.reduce((max, g) => Math.max(max, g.lista.length), 0)

  const columnasTransporteUnidades: { header: string; key: string; width?: number }[] = [...columnasBaseTransporteUnidades]
  for (let i = 1; i <= maxUnidades; i++) {
    columnasTransporteUnidades.push({ header: `Hora de llegada unidad ${i}`, key: `llegada${i}`, width: 24 })
    columnasTransporteUnidades.push({ header: `Hora de salida unidad ${i}`, key: `salida${i}`, width: 24 })
  }
  columnasTransporteUnidades.push({ header: 'Observación', key: 'observacion', width: 45 })

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Transporte')
  sheet.columns = columnasTransporteUnidades.map((c) => ({ header: c.header, key: c.key, width: c.width }))
  // Más alta y centrada para que el encabezado se lea completo y cómodo, no
  // pegado al borde ni partido en dos líneas por un ancho justo.
  sheet.getRow(1).height = 30
  sheet.getRow(1).font = { bold: true }
  sheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' }
  fijarEncabezadoYFiltro(sheet, columnasTransporteUnidades)

  for (const g of grupos) {
    const fila: Record<string, string | number> = {
      anio: getIsoYear(g.fecha),
      semana: getIsoWeek(g.fecha),
      dia: diaSinTilde(diaSemana(g.fecha)).toUpperCase(),
      finca: g.finca,
    }
    g.lista.forEach((u, i) => {
      fila[`llegada${i + 1}`] = horaCorta(u.hora_llegada)
      fila[`salida${i + 1}`] = horaCorta(u.hora_salida)
    })
    fila.observacion = g.lista
      .map((u) => u.observaciones)
      .filter((o): o is string => !!o)
      .join(' / ')
    sheet.addRow(fila)
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

export function exportToPdf(filas: FilaProduccion[], filename = 'produccion_banano.pdf') {
  const filasOrdenadas = [...filas].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca),
  )

  const doc = new jsPDF({ orientation: 'landscape' })
  doc.setFontSize(14)
  doc.text('Producción de cajas de banano', 14, 15)

  autoTable(doc, {
    startY: 22,
    head: [columns.map((c) => c.header)],
    body: filasOrdenadas.map((f) => columns.map((c) => String(f[c.key] ?? ''))),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [21, 128, 61] },
  })

  doc.save(filename)
}

const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

interface FilaExportLluvia {
  finca: string
  fecha: string
  milimetros: number
}

const columnasLluvia = [
  { header: 'Finca', key: 'finca', width: 20 },
  { header: 'Año', key: 'anio', width: 10 },
  { header: 'Número de mes', key: 'numeroMes', width: 14 },
  { header: 'Mes', key: 'mes', width: 14 },
  { header: 'Día', key: 'dia', width: 8 },
  { header: 'Milímetros', key: 'milimetros', width: 12 },
]

export async function exportLluviaToExcel(filas: FilaExportLluvia[], filename = 'lluvia.xlsx') {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Lluvia')

  sheet.columns = columnasLluvia.map((c) => ({ header: c.header, key: c.key, width: c.width }))
  sheet.getRow(1).font = { bold: true }
  fijarEncabezadoYFiltro(sheet, columnasLluvia)

  // Por día primero (y dentro de un mismo día, en el orden fijo de fincas):
  // así se ve qué fincas reportaron lluvia cada día, en vez de agrupar todo
  // el historial de una finca antes de pasar a la siguiente.
  const ordenadas = [...filas].sort((a, b) => a.fecha.localeCompare(b.fecha) || posicionFinca(a.finca) - posicionFinca(b.finca))
  for (const f of ordenadas) {
    const [anioTexto, mesTexto, diaTexto] = f.fecha.split('-')
    const numeroMes = Number(mesTexto)
    sheet.addRow({
      finca: f.finca,
      anio: Number(anioTexto),
      numeroMes,
      mes: MESES[numeroMes - 1],
      dia: Number(diaTexto),
      milimetros: f.milimetros,
    })
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

export interface ColumnaEdadExport {
  edad: number
  color: ColorCinta
}

export interface FilaViajeExport {
  viaje: number
  hora: string
  lote: string
  garruchero: string
  valoresPorEdad: number[] // mismo orden que `columnas`
  total: number
  recusados: number // total de racimos recusados en ese viaje
  detalleRecusados: string // ej. "BR: 2, RPT: 1" — vacío si no hubo
}

export interface FilaConsolidadoLoteExport {
  lote: string
  valoresPorEdad: number[]
  total: number
}

export interface ColumnaRecusadoExport {
  codigo: string
  descripcion: string
}

export interface FilaConsolidadoRecusadoExport {
  lote: string
  valoresPorCodigo: number[] // mismo orden que `codigosRecusados`
  total: number
}

/** Un bloque por cuadrilla — el formato en papel es una hoja por cuadrilla. */
export interface GrupoCuadrillaExport {
  etiqueta: string // "Cuadrilla 1" | "Sin cuadrilla asignada"
  viajes: FilaViajeExport[]
  totalesPorEdad: number[]
  totalGeneral: number
  totalRecusados: number
  /** Quien hizo el registro de esa cuadrilla (nombre + firma en PNG data URL); vacío si no se registró. */
  responsable?: { nombre: string; firma: string }
}

interface ParametrosBarcadilla {
  finca: string
  fecha: string
  semana: number
  anio: number
  columnas: ColumnaEdadExport[]
  viajes: FilaViajeExport[]
  consolidado: FilaConsolidadoLoteExport[]
  totalesPorEdad: number[]
  totalGeneral: number
  codigosRecusados: ColumnaRecusadoExport[]
  consolidadoRecusados: FilaConsolidadoRecusadoExport[]
  totalesPorCodigoRecusado: number[]
  totalGeneralRecusados: number
  gruposPorCuadrilla: GrupoCuadrillaExport[]
}

/** Encabezado de edad con el color real de esa cinta, igual al badge que ya se ve en la app. */
function encabezadoEdad(celda: ExcelJS.Cell, color: ColorCinta) {
  const estilo = ESTILO_CINTA[color]
  celda.font = { bold: true, color: { argb: argbDe(estilo.texto) } }
  celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbDe(estilo.bg) } }
  celda.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
}

export async function exportBarcadillaToExcel(params: ParametrosBarcadilla, filename = 'barcadilla.xlsx') {
  const {
    finca,
    fecha,
    semana,
    anio,
    columnas,
    viajes,
    consolidado,
    totalesPorEdad,
    totalGeneral,
    codigosRecusados,
    consolidadoRecusados,
    totalesPorCodigoRecusado,
    totalGeneralRecusados,
  } = params
  const workbook = new ExcelJS.Workbook()

  // --- Hoja 1: viajes, uno por fila (igual al formato en papel) ---
  const encabezadosViajes = [
    'Viaje',
    'Hora',
    'Lote',
    'Garruchero',
    ...columnas.map((c) => `Edad ${c.edad}`),
    'Total racimos',
    'Recusados',
    'Defectos',
  ]
  const sheetViajes = workbook.addWorksheet('Viajes')
  sheetViajes.mergeCells(1, 1, 1, encabezadosViajes.length)
  sheetViajes.getCell(1, 1).value = `${finca} · ${fecha} · Semana ${semana}/${anio}`
  sheetViajes.getCell(1, 1).font = { bold: true, size: 12 }
  sheetViajes.addRow([])

  sheetViajes.getColumn(1).width = 10
  sheetViajes.getColumn(2).width = 10
  sheetViajes.getColumn(3).width = 14
  sheetViajes.getColumn(4).width = 22
  for (let i = 0; i < columnas.length; i++) sheetViajes.getColumn(5 + i).width = 12
  sheetViajes.getColumn(5 + columnas.length).width = 16
  sheetViajes.getColumn(6 + columnas.length).width = 12
  sheetViajes.getColumn(7 + columnas.length).width = 20

  const filaEncabezadoViajes = sheetViajes.addRow(encabezadosViajes)
  filaEncabezadoViajes.font = { bold: true }
  columnas.forEach((c, i) => encabezadoEdad(filaEncabezadoViajes.getCell(5 + i), c.color))

  for (const v of viajes) {
    sheetViajes.addRow([v.viaje, v.hora, v.lote, v.garruchero, ...v.valoresPorEdad, v.total, v.recusados || '', v.detalleRecusados])
  }

  const filaTotalViajes = sheetViajes.addRow(['', '', '', 'TOTAL', ...totalesPorEdad, totalGeneral, totalGeneralRecusados, ''])
  filaTotalViajes.font = { bold: true }

  sheetViajes.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: encabezadosViajes.length } }
  sheetViajes.views = [{ state: 'frozen', xSplit: 0, ySplit: 3 }]

  // --- Hoja 2: consolidado lote a lote ---
  const encabezadosConsolidado = ['Lote', ...columnas.map((c) => `Edad ${c.edad}`), 'Total']
  const sheetConsolidado = workbook.addWorksheet('Consolidado por lote')
  sheetConsolidado.mergeCells(1, 1, 1, encabezadosConsolidado.length)
  sheetConsolidado.getCell(1, 1).value = `${finca} · ${fecha} · Semana ${semana}/${anio}`
  sheetConsolidado.getCell(1, 1).font = { bold: true, size: 12 }
  sheetConsolidado.addRow([])

  sheetConsolidado.getColumn(1).width = 16
  for (let i = 0; i < columnas.length; i++) sheetConsolidado.getColumn(2 + i).width = 12
  sheetConsolidado.getColumn(2 + columnas.length).width = 14

  const filaEncabezadoConsolidado = sheetConsolidado.addRow(encabezadosConsolidado)
  filaEncabezadoConsolidado.font = { bold: true }
  columnas.forEach((c, i) => encabezadoEdad(filaEncabezadoConsolidado.getCell(2 + i), c.color))

  for (const f of consolidado) {
    sheetConsolidado.addRow([f.lote, ...f.valoresPorEdad, f.total])
  }
  const filaTotalConsolidado = sheetConsolidado.addRow(['TOTAL', ...totalesPorEdad, totalGeneral])
  filaTotalConsolidado.font = { bold: true }

  // --- Hoja 3: racimos recusados por lote y tipo de defecto ---
  const sheetRecusados = workbook.addWorksheet('Recusados')
  if (codigosRecusados.length === 0) {
    sheetRecusados.getCell(1, 1).value = `${finca} · ${fecha} · Semana ${semana}/${anio} — Sin racimos recusados registrados.`
    sheetRecusados.getCell(1, 1).font = { bold: true, size: 12 }
  } else {
    const encabezadosRecusados = ['Lote', ...codigosRecusados.map((c) => `${c.codigo} - ${c.descripcion}`), 'Total']
    sheetRecusados.mergeCells(1, 1, 1, encabezadosRecusados.length)
    sheetRecusados.getCell(1, 1).value = `${finca} · ${fecha} · Semana ${semana}/${anio}`
    sheetRecusados.getCell(1, 1).font = { bold: true, size: 12 }
    sheetRecusados.addRow([])

    sheetRecusados.getColumn(1).width = 16
    for (let i = 0; i < codigosRecusados.length; i++) sheetRecusados.getColumn(2 + i).width = 18
    sheetRecusados.getColumn(2 + codigosRecusados.length).width = 14

    const filaEncabezadoRecusados = sheetRecusados.addRow(encabezadosRecusados)
    filaEncabezadoRecusados.font = { bold: true }

    for (const f of consolidadoRecusados) {
      sheetRecusados.addRow([f.lote, ...f.valoresPorCodigo, f.total])
    }
    const filaTotalRecusados = sheetRecusados.addRow(['TOTAL', ...totalesPorCodigoRecusado, totalGeneralRecusados])
    filaTotalRecusados.font = { bold: true }
  }

  const buffer = await workbook.xlsx.writeBuffer()
  downloadBlob(new Blob([buffer], { type: 'application/octet-stream' }), filename)
}

export function exportBarcadillaToPdf(params: ParametrosBarcadilla, filename = 'barcadilla.pdf') {
  const {
    finca,
    fecha,
    semana,
    anio,
    columnas,
    consolidado,
    totalesPorEdad,
    totalGeneral,
    codigosRecusados,
    consolidadoRecusados,
    totalesPorCodigoRecusado,
    totalGeneralRecusados,
    gruposPorCuadrilla,
  } = params
  const doc = new jsPDF({ orientation: 'landscape' })
  const encabezadosEdad = columnas.map((c) => `Edad ${c.edad} (${nombreCinta(c.color)})`)

  // Geometría de la hoja (A4 horizontal, ~297×210mm) — dos columnas, igual
  // al formato BANASAN en papel: izquierda = datos del día, derecha = la
  // franja alta y angosta de "Muestreo grado y peso".
  const colIzqX = 10
  const colIzqAncho = 176
  const colDerX = 190
  const margenDer = 10

  // --- Una página por cuadrilla, igual al formato en papel (una hoja = una cuadrilla) ---
  const grupos: typeof gruposPorCuadrilla =
    gruposPorCuadrilla.length > 0
      ? gruposPorCuadrilla
      : [{ etiqueta: 'Sin cuadrilla asignada', viajes: [], totalesPorEdad: columnas.map(() => 0), totalGeneral: 0, totalRecusados: 0 }]

  grupos.forEach((grupo, iGrupo) => {
    if (iGrupo > 0) doc.addPage()

    // Barra de título, igual al encabezado del formato (más baja que antes
    // para dejarle más alto a la tabla de viajes).
    doc.setDrawColor(0)
    doc.rect(colIzqX, 10, 287 - colIzqX, 7)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text('BANASAN', colIzqX + 3, 14.7)
    doc.setFontSize(11)
    doc.text('CONTROL DE BARCADILLA', 148.5, 14.7, { align: 'center' })
    doc.setFont('helvetica', 'normal')

    // Finca / Fecha / Semana / Cuadrilla, como casillas del formato.
    autoTable(doc, {
      startY: 19,
      margin: { left: colIzqX, right: 297 - 65 },
      theme: 'grid',
      styles: { fontSize: 6.5, cellPadding: 0.8 },
      body: [
        ['FINCA', finca],
        ['FECHA', fecha],
        ['SEMANA', `${semana}/${anio}`],
        ['CUADRILLA', grupo.etiqueta],
      ],
      columnStyles: { 0: { fontStyle: 'bold', fillColor: [240, 240, 240] } },
    })
    const finFinca = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 36

    // Inventario de fruta: la cinta/edad de cada una de las 6 edades que maneja
    // la app (lo único de ese recuadro que sí tenemos registrado); grado queda
    // en blanco porque eso se mide aparte (Perfil de racimo/Evaluación de banda).
    // El recuadro se dibuja DESPUÉS de la tabla, con la altura real que ocupó
    // (6 edades no caben en las 4 filas del papel original). Todo achicado al
    // mínimo para dejarle más espacio a la tabla de viajes, que puede traer
    // 20+ filas en un día de mucha cosecha.
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7)
    doc.text('INVENTARIO DE FRUTA', 65 + 2, 22.5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(5.5)
    doc.text('Identificación de corte: __________', 65 + 2, 26)
    doc.text('N° de embarque: __________', 130, 26)
    autoTable(doc, {
      startY: 27.5,
      margin: { left: 65, right: 297 - 186 },
      theme: 'grid',
      styles: { fontSize: 5.5, cellPadding: 0.4 },
      head: [['Color cinta', 'Edad', 'Grado']],
      body: columnas.map((c) => [nombreCinta(c.color), String(c.edad), '']),
      headStyles: { fillColor: [21, 94, 61], halign: 'center' },
      columnStyles: { 0: { halign: 'center' }, 1: { halign: 'center' }, 2: { halign: 'center' } },
    })
    const finInventario = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 49
    doc.rect(65, 19, 121, finInventario - 19)

    // Muestreo grado y peso: franja angosta a la derecha, igual al papel —
    // en blanco, porque esos datos se registran en otra pantalla, no aquí.
    const filasMuestreo = Array.from({ length: 42 }, (_, i) => [String(i + 1), '', '', '', '', '', ''])
    autoTable(doc, {
      startY: 19,
      margin: { left: colDerX, right: margenDer },
      theme: 'grid',
      styles: { fontSize: 6, cellPadding: 0.6, halign: 'center' },
      head: [['No.', 'Lote', 'Edad cinta', 'Falsa+', 'Manos racimo', 'Grado sub-basal', 'Peso racimo']],
      body: filasMuestreo,
      headStyles: { fillColor: [21, 94, 61], fontSize: 6 },
    })

    // Tabla principal: Viaje/Hora/Lote/Garruchero, "Detalle cintas" (una
    // columna por edad, coloreada con su cinta) y "Racimos rechazados"
    // (cantidad + defectos), igual a las columnas del papel. Arranca debajo
    // de lo que haya quedado más abajo entre la caja Finca y el Inventario.
    const inicioGrid = Math.max(finFinca, finInventario) + 3
    autoTable(doc, {
      startY: inicioGrid,
      margin: { left: colIzqX, right: 297 - (colIzqX + colIzqAncho) },
      styles: { fontSize: 6.5, cellPadding: 1 },
      headStyles: { fillColor: [21, 94, 61] },
      footStyles: { fillColor: [235, 245, 240], textColor: [21, 94, 61], fontStyle: 'bold' },
      head: [
        [
          { content: 'Viaje', rowSpan: 2 },
          { content: 'Hora', rowSpan: 2 },
          { content: 'Lote', rowSpan: 2 },
          { content: 'Garruchero', rowSpan: 2 },
          { content: 'Detalle cintas', colSpan: columnas.length, styles: { halign: 'center' } },
          { content: 'Total racimos', rowSpan: 2 },
          { content: 'Racimos rechazados', colSpan: 2, styles: { halign: 'center' } },
        ],
        [
          ...columnas.map((c) => ({
            content: String(c.edad),
            styles: { fillColor: rgbDeHex(ESTILO_CINTA[c.color].bg), textColor: rgbDeHex(ESTILO_CINTA[c.color].texto) },
          })),
          'Cantidad',
          'Defectos',
        ],
      ],
      body: grupo.viajes.map((v) => [v.viaje, v.hora, v.lote, v.garruchero, ...v.valoresPorEdad, v.total, v.recusados || '', v.detalleRecusados]),
      foot: [['', '', '', 'TOTAL', ...grupo.totalesPorEdad, grupo.totalGeneral, grupo.totalRecusados, '']],
    })

    // Razones de rechazo y firma, mucho más compactas — esta sección es solo
    // de referencia, no necesita el mismo tamaño que la tabla de viajes.
    let siguienteY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? inicioGrid
    siguienteY += 3
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.5)
    doc.text('RAZONES DE RECHAZO DE RACIMOS', colIzqX, siguienteY)
    doc.setFont('helvetica', 'normal')
    const col1 = RAZONES_RECHAZO.slice(0, 6)
    const col2 = RAZONES_RECHAZO.slice(6, 12)
    const col3 = RAZONES_RECHAZO.slice(12, 18)
    autoTable(doc, {
      startY: siguienteY + 1.5,
      margin: { left: colIzqX, right: 297 - (colIzqX + colIzqAncho) },
      theme: 'grid',
      styles: { fontSize: 5, cellPadding: 0.4 },
      body: col1.map((r, i) => [
        `(${r.codigo}) ${r.descripcion}`,
        `(${col2[i].codigo}) ${col2[i].descripcion}`,
        `(${col3[i].codigo}) ${col3[i].descripcion}`,
      ]),
    })

    siguienteY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? siguienteY
    siguienteY += 4
    doc.setFontSize(6.5)
    doc.setFont('helvetica', 'bold')
    doc.text('RESPONSABLE FINCA', colIzqX, siguienteY)
    doc.setFont('helvetica', 'normal')
    if (grupo.responsable) {
      // Nombre y firma capturados al crear la cuadrilla (en vez del
      // renglón en blanco para firmar a mano después de imprimir).
      doc.text(`Nombre: ${grupo.responsable.nombre}`, colIzqX, siguienteY + 4)
      doc.text('Firma:', colIzqX, siguienteY + 8)
      try {
        doc.addImage(grupo.responsable.firma, 'PNG', colIzqX + 10, siguienteY + 2.5, 40, 16)
      } catch {
        // Si la imagen quedó mal formada, se deja solo el nombre.
      }
    } else {
      doc.text('Nombre: ___________________________________', colIzqX, siguienteY + 4)
      doc.text('Cargo: ___________________________________', colIzqX, siguienteY + 8)
    }
  })

  // --- Resúmenes del día completo (todas las cuadrillas juntas) ---
  doc.addPage()
  doc.setFontSize(14)
  doc.text('Control de barcadilla', 14, 15)
  doc.setFontSize(11)
  doc.text(`${finca} · ${fecha} · Semana ${semana}/${anio}`, 14, 22)
  doc.text('Consolidado por lote', 14, 28)
  autoTable(doc, {
    startY: 33,
    head: [['Lote', ...encabezadosEdad, 'Total']],
    body: consolidado.map((f) => [f.lote, ...f.valoresPorEdad, f.total]),
    foot: [['TOTAL', ...totalesPorEdad, totalGeneral]],
    styles: { fontSize: 7 },
    headStyles: { fillColor: [21, 94, 61] },
    footStyles: { fillColor: [235, 245, 240], textColor: [21, 94, 61], fontStyle: 'bold' },
  })

  let siguienteY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 33
  doc.setFontSize(11)
  doc.text('Racimos recusados por lote y defecto', 14, siguienteY + 10)
  if (codigosRecusados.length === 0) {
    doc.setFontSize(9)
    doc.text('Sin racimos recusados registrados.', 14, siguienteY + 16)
  } else {
    const encabezadosRecusados = codigosRecusados.map((c) => `${c.codigo} (${c.descripcion})`)
    autoTable(doc, {
      startY: siguienteY + 13,
      head: [['Lote', ...encabezadosRecusados, 'Total']],
      body: consolidadoRecusados.map((f) => [f.lote, ...f.valoresPorCodigo, f.total]),
      foot: [['TOTAL', ...totalesPorCodigoRecusado, totalGeneralRecusados]],
      styles: { fontSize: 7 },
      headStyles: { fillColor: [153, 27, 27] },
      footStyles: { fillColor: [254, 242, 242], textColor: [153, 27, 27], fontStyle: 'bold' },
    })
  }

  doc.save(filename)
}
