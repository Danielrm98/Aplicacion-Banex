// Lee, en el navegador, la hoja "Total" del Excel de presupuesto anual
// ("Ppto GRUPO BANEX") para traer el presupuesto semanal de racimos a
// cosechar (columna G) y de cajas de 18,6/20kg de 1a clase (columna AB),
// usando el Año/Semana de cosecha (columnas I/J) como la fecha real de
// cada fila — el Año de las columnas B/C es una etiqueta de "año de
// campaña" (arranca en la semana 41 del año calendario anterior), no el
// año calendario real.
//
// Los rangos de abajo fueron confirmados con el usuario sobre la versión
// "v3" de este archivo (dic/2026): el presupuesto de racimos solo es real
// desde la semana 42/2025 hasta la semana 41/2026 (un ciclo anual de
// embolse→cosecha completo); de ahí en adelante el Excel ya está
// extrapolando sobre hectáreas de embolse que todavía no existen. El de
// cajas sí cubre el año calendario completo, semana 1 a 52 de 2026. Si se
// sube una versión de un año siguiente, estos rangos hay que revisarlos de
// nuevo contra la hoja "Total" de ese archivo.
import ExcelJS from 'exceljs'
import type { SupabaseClient } from '@supabase/supabase-js'

const NOMBRE_HOJA = 'total'
const FILA_INICIO_DATOS = 7
const COL_RACIMOS = 7 // G: "Racimos totales por semana"
const COL_ANIO_COSECHA = 9 // I: "Año" (de "Fecha de cosecha")
const COL_SEMANA_COSECHA = 10 // J: "Semana" (de "Fecha de cosecha")
const COL_CAJAS = 28 // AB: "Total cajas de 18,6 Kg de 1era clase"
const COL_CAJAS_HA = 30 // AD: "Productividad fruta de 1era clase" (= AB ÷ hectáreas en producción)

const RANGO_RACIMOS = { desde: { anio: 2025, semana: 42 }, hasta: { anio: 2026, semana: 41 } }
const RANGO_CAJAS = { desde: { anio: 2026, semana: 1 }, hasta: { anio: 2026, semana: 52 } }

function enRango(anio: number, semana: number, rango: { desde: { anio: number; semana: number }; hasta: { anio: number; semana: number } }): boolean {
  const clave = anio * 100 + semana
  return clave >= rango.desde.anio * 100 + rango.desde.semana && clave <= rango.hasta.anio * 100 + rango.hasta.semana
}

function valorCelda(cell: ExcelJS.Cell): number | null {
  const v = cell.value
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return v
  if (typeof v === 'object' && 'result' in v) {
    const resultado = (v as { result?: unknown }).result
    return typeof resultado === 'number' ? resultado : null
  }
  return null
}

export interface FilaPresupuesto {
  anio: number
  semana: number
  racimos: number | null
  cajas: number | null
  cajasHa: number | null
}

export interface ResultadoImportacionPresupuesto {
  filas: FilaPresupuesto[]
  totalRacimos: number
  totalCajas: number
  totalCajasHa: number
  semanasRacimos: number
  semanasCajas: number
}

export function procesarLibroPresupuesto(workbook: ExcelJS.Workbook): ResultadoImportacionPresupuesto {
  const sheet = workbook.worksheets.find((s) => s.name.trim().toLowerCase() === NOMBRE_HOJA)
  if (!sheet) {
    throw new Error('No se encontró la hoja "Total" en este archivo.')
  }

  const filas: FilaPresupuesto[] = []

  for (let fila = FILA_INICIO_DATOS; fila <= sheet.rowCount; fila++) {
    const row = sheet.getRow(fila)
    const anio = valorCelda(row.getCell(COL_ANIO_COSECHA))
    const semana = valorCelda(row.getCell(COL_SEMANA_COSECHA))
    if (anio === null || semana === null) break // fin de los datos de esta hoja

    const racimosCelda = valorCelda(row.getCell(COL_RACIMOS))
    const cajasCelda = valorCelda(row.getCell(COL_CAJAS))
    const cajasHaCelda = valorCelda(row.getCell(COL_CAJAS_HA))

    const racimos = racimosCelda !== null && enRango(anio, semana, RANGO_RACIMOS) ? racimosCelda : null
    const cajas = cajasCelda !== null && enRango(anio, semana, RANGO_CAJAS) ? cajasCelda : null
    const cajasHa = cajasHaCelda !== null && enRango(anio, semana, RANGO_CAJAS) ? cajasHaCelda : null

    if (racimos !== null || cajas !== null || cajasHa !== null) {
      filas.push({ anio, semana, racimos, cajas, cajasHa })
    }
  }

  return {
    filas,
    totalRacimos: filas.reduce((suma, f) => suma + (f.racimos ?? 0), 0),
    totalCajas: filas.reduce((suma, f) => suma + (f.cajas ?? 0), 0),
    totalCajasHa: filas.reduce((suma, f) => suma + (f.cajasHa ?? 0), 0),
    semanasRacimos: filas.filter((f) => f.racimos !== null).length,
    semanasCajas: filas.filter((f) => f.cajas !== null).length,
  }
}

export async function leerLibroExcel(file: File): Promise<ExcelJS.Workbook> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  return workbook
}

/**
 * Guarda (upsert por año+semana) lo ya procesado. Si una fila solo trae
 * racimos o solo cajas, no se toca la otra columna de esa semana (para no
 * borrar un dato ya importado de un archivo anterior con otro rango).
 */
export async function guardarImportacionPresupuesto(
  supabase: SupabaseClient,
  resultado: ResultadoImportacionPresupuesto,
  userId: string,
): Promise<void> {
  const filasConRacimos = resultado.filas.filter((f) => f.racimos !== null)
  const filasConCajas = resultado.filas.filter((f) => f.cajas !== null)

  if (filasConRacimos.length > 0) {
    const { error } = await supabase.from('presupuestos_semana').upsert(
      filasConRacimos.map((f) => ({ anio: f.anio, semana: f.semana, racimos_presupuestados: f.racimos, updated_by: userId })),
      { onConflict: 'anio,semana' },
    )
    if (error) throw new Error(error.message)
  }
  if (filasConCajas.length > 0) {
    const { error } = await supabase.from('presupuestos_semana').upsert(
      filasConCajas.map((f) => ({
        anio: f.anio,
        semana: f.semana,
        cajas_20kg_presupuestadas: f.cajas,
        cajas_ha_presupuestadas: f.cajasHa,
        updated_by: userId,
      })),
      { onConflict: 'anio,semana' },
    )
    if (error) throw new Error(error.message)
  }
}
