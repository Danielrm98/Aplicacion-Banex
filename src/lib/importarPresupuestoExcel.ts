// Lee, en el navegador, el Excel de presupuesto anual ("Ppto GRUPO BANEX")
// para traer el presupuesto semanal de racimos a cosechar (columna G) y de
// cajas de 18,6/20kg de 1a clase (columna AB), usando el Año/Semana de
// cosecha (columnas I/J) como la fecha real de cada fila — el Año de las
// columnas B/C es una etiqueta de "año de campaña" (arranca en la semana 41
// del año calendario anterior), no el año calendario real.
//
// Los rangos de abajo fueron confirmados con el usuario sobre la versión
// "v3" de este archivo (dic/2026): el presupuesto de racimos solo es real
// desde la semana 42/2025 hasta la semana 41/2026 (un ciclo anual de
// embolse→cosecha completo); de ahí en adelante el Excel ya está
// extrapolando sobre hectáreas de embolse que todavía no existen. El de
// cajas sí cubre el año calendario completo, semana 1 a 52 de 2026. Si se
// sube una versión de un año siguiente, estos rangos hay que revisarlos de
// nuevo contra la hoja "Total" de ese archivo.
//
// Además de la hoja "Total" (consolidado del grupo, finca 'TOTAL'), el
// mismo libro trae una hoja por finca con exactamente el mismo formato —
// se importan también, para poder filtrar las tarjetas de Inicio por
// finca. Confirmado con el usuario y verificado sumando las hojas por
// finca contra la hoja "Total" (coincide exacto semana a semana):
// - Florida y Las Delicias se unifican en FLORIDA (mismo criterio que
//   FINCAS_UNIFICADAS en ProductionForm.tsx).
// - Golondrina Nueva y Golondrina Vieja se unifican en LAS GOLONDRINAS.
// - Tamacara, Lucila Marina y Milady traen varias hojas (la finca
//   establecida, un proyecto nuevo aparte, etc.) — se usa directo la hoja
//   "... total"/"... Total" de cada una (ya es la suma), no la propia más
//   el proyecto aparte (sumar ambas otra vez duplicaría).
import ExcelJS from 'exceljs'
import type { SupabaseClient } from '@supabase/supabase-js'

const NOMBRE_HOJA_TOTAL = 'total'
const FILA_INICIO_DATOS = 7
const COL_RACIMOS = 7 // G: "Racimos totales por semana"
const COL_ANIO_COSECHA = 9 // I: "Año" (de "Fecha de cosecha")
const COL_SEMANA_COSECHA = 10 // J: "Semana" (de "Fecha de cosecha")
const COL_CAJAS = 28 // AB: "Total cajas de 18,6 Kg de 1era clase"
const COL_HECTAREAS_PRODUCCION = 29 // AC: "Hectáreas en producción"

const RANGO_RACIMOS = { desde: { anio: 2025, semana: 42 }, hasta: { anio: 2026, semana: 41 } }
const RANGO_CAJAS = { desde: { anio: 2026, semana: 1 }, hasta: { anio: 2026, semana: 52 } }

// Hoja(s) exacta(s) del Excel que alimentan cada finca del catálogo de la
// app. Una finca con más de una hoja se suma fila a fila (mismo año+semana).
const HOJAS_POR_FINCA: { finca: string; hojas: string[] }[] = [
  { finca: 'COSTANERA', hojas: ['Costanera'] },
  { finca: 'DILIA ESTHER', hojas: ['Dilia Esther'] },
  { finca: 'ESMERALDA', hojas: ['Esmeralda'] },
  { finca: 'FLORIDA', hojas: ['Florida', 'Las Delicias'] },
  { finca: 'GLORIA MERCEDES', hojas: ['Gloria Mercedes'] },
  { finca: 'LAS GOLONDRINAS', hojas: ['Golondrina Nueva', 'Golondrina Vieja'] },
  { finca: 'LA MARIA', hojas: ['La Maria'] },
  { finca: 'LUCILA MARINA', hojas: ['Lucila Marina total'] },
  { finca: 'MACONDO', hojas: ['Macondo'] },
  { finca: 'MILADY', hojas: ['Milady Total'] },
  { finca: 'RAQUELITA', hojas: ['Raquelita'] },
  { finca: 'TAMACARA', hojas: ['Tamacara total'] },
  { finca: 'TROPICANA', hojas: ['Tropicana'] },
]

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
  // Presupuesto desglosado por finca (mismas hojas del libro, una por
  // finca o varias unificadas en una sola, ver HOJAS_POR_FINCA).
  porFinca: { finca: string; filas: FilaPresupuesto[] }[]
  // Fincas del catálogo cuya(s) hoja(s) no se encontraron en este libro —
  // esa finca se queda sin presupuesto propio (las tarjetas de Inicio la
  // mostrarán como "sin datos" al filtrarla).
  fincasOmitidas: string[]
}

interface FilaCruda {
  anio: number
  semana: number
  racimos: number | null
  cajas: number | null
  hectareasProduccion: number | null
}

// Lee una hoja (la "Total" o la de una finca, mismo formato exacto) fila a
// fila sin aplicar todavía los rangos válidos — eso se hace después de
// sumar, por si hay que combinar más de una hoja en una sola finca.
function leerFilasCrudas(sheet: ExcelJS.Worksheet): FilaCruda[] {
  const filas: FilaCruda[] = []
  for (let fila = FILA_INICIO_DATOS; fila <= sheet.rowCount; fila++) {
    const row = sheet.getRow(fila)
    const anio = valorCelda(row.getCell(COL_ANIO_COSECHA))
    const semana = valorCelda(row.getCell(COL_SEMANA_COSECHA))
    if (anio === null || semana === null) break // fin de los datos de esta hoja
    filas.push({
      anio,
      semana,
      racimos: valorCelda(row.getCell(COL_RACIMOS)),
      cajas: valorCelda(row.getCell(COL_CAJAS)),
      hectareasProduccion: valorCelda(row.getCell(COL_HECTAREAS_PRODUCCION)),
    })
  }
  return filas
}

// Suma (por año+semana) las filas crudas de una o varias hojas de la misma
// finca, y recién ahí aplica los rangos válidos y calcula cajas/ha sobre el
// total combinado (nunca sumando los cajas/ha de cada hoja por separado,
// que es una tasa, no una cantidad).
function combinarFilas(hojas: FilaCruda[][]): FilaPresupuesto[] {
  const acumulado = new Map<string, { anio: number; semana: number; racimos: number; cajas: number; hectareas: number }>()
  for (const filasHoja of hojas) {
    for (const f of filasHoja) {
      const clave = `${f.anio}-${f.semana}`
      const acc = acumulado.get(clave) ?? { anio: f.anio, semana: f.semana, racimos: 0, cajas: 0, hectareas: 0 }
      acc.racimos += f.racimos ?? 0
      acc.cajas += f.cajas ?? 0
      acc.hectareas += f.hectareasProduccion ?? 0
      acumulado.set(clave, acc)
    }
  }

  const filas: FilaPresupuesto[] = []
  for (const acc of acumulado.values()) {
    const racimos = enRango(acc.anio, acc.semana, RANGO_RACIMOS) ? acc.racimos : null
    const enRangoCajas = enRango(acc.anio, acc.semana, RANGO_CAJAS)
    const cajas = enRangoCajas ? acc.cajas : null
    const cajasHa = enRangoCajas && acc.hectareas > 0 ? acc.cajas / acc.hectareas : null
    if (racimos !== null || cajas !== null || cajasHa !== null) {
      filas.push({ anio: acc.anio, semana: acc.semana, racimos, cajas, cajasHa })
    }
  }
  return filas
}

export function procesarLibroPresupuesto(workbook: ExcelJS.Workbook): ResultadoImportacionPresupuesto {
  const hojaTotal = workbook.worksheets.find((s) => s.name.trim().toLowerCase() === NOMBRE_HOJA_TOTAL)
  if (!hojaTotal) {
    throw new Error('No se encontró la hoja "Total" en este archivo.')
  }

  const filas = combinarFilas([leerFilasCrudas(hojaTotal)])

  const porFinca: { finca: string; filas: FilaPresupuesto[] }[] = []
  const fincasOmitidas: string[] = []
  for (const grupo of HOJAS_POR_FINCA) {
    const hojasEncontradas = grupo.hojas.map((nombre) => workbook.worksheets.find((s) => s.name.trim() === nombre))
    if (hojasEncontradas.some((h) => !h)) {
      fincasOmitidas.push(grupo.finca)
      continue
    }
    const filasFinca = combinarFilas(hojasEncontradas.map((h) => leerFilasCrudas(h!)))
    porFinca.push({ finca: grupo.finca, filas: filasFinca })
  }

  return {
    filas,
    totalRacimos: filas.reduce((suma, f) => suma + (f.racimos ?? 0), 0),
    totalCajas: filas.reduce((suma, f) => suma + (f.cajas ?? 0), 0),
    totalCajasHa: filas.reduce((suma, f) => suma + (f.cajasHa ?? 0), 0),
    semanasRacimos: filas.filter((f) => f.racimos !== null).length,
    semanasCajas: filas.filter((f) => f.cajas !== null).length,
    porFinca,
    fincasOmitidas,
  }
}

export async function leerLibroExcel(file: File): Promise<ExcelJS.Workbook> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  return workbook
}

/**
 * Guarda (upsert por año+semana+finca) lo ya procesado: el consolidado
 * ('TOTAL') y cada finca reconocida. Si una fila solo trae racimos o solo
 * cajas, no se toca la otra columna de esa semana/finca (para no borrar un
 * dato ya importado de un archivo anterior con otro rango).
 */
export async function guardarImportacionPresupuesto(
  supabase: SupabaseClient,
  resultado: ResultadoImportacionPresupuesto,
  userId: string,
): Promise<void> {
  const grupos: { finca: string; filas: FilaPresupuesto[] }[] = [{ finca: 'TOTAL', filas: resultado.filas }, ...resultado.porFinca]

  for (const grupo of grupos) {
    const filasConRacimos = grupo.filas.filter((f) => f.racimos !== null)
    const filasConCajas = grupo.filas.filter((f) => f.cajas !== null)

    if (filasConRacimos.length > 0) {
      const { error } = await supabase.from('presupuestos_semana').upsert(
        filasConRacimos.map((f) => ({ anio: f.anio, semana: f.semana, finca: grupo.finca, racimos_presupuestados: f.racimos, updated_by: userId })),
        { onConflict: 'anio,semana,finca' },
      )
      if (error) throw new Error(`${grupo.finca}: ${error.message}`)
    }
    if (filasConCajas.length > 0) {
      const { error } = await supabase.from('presupuestos_semana').upsert(
        filasConCajas.map((f) => ({
          anio: f.anio,
          semana: f.semana,
          finca: grupo.finca,
          cajas_20kg_presupuestadas: f.cajas,
          cajas_ha_presupuestadas: f.cajasHa,
          updated_by: userId,
        })),
        { onConflict: 'anio,semana,finca' },
      )
      if (error) throw new Error(`${grupo.finca}: ${error.message}`)
    }
  }
}
