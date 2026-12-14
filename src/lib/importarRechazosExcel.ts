// Lee, en el navegador, la hoja "BD Producción Diaria" del Excel de
// producción diaria ("Reporte de Producción - Diaria ... BORRADOR.xlsx")
// para traer el rechazo semanal por finca: columna K "Cajas Rechazadas"
// (calidad) y columna L "Cajas Manejo", que hoy no se capturan en ningún
// formulario de la app. Se importa como agregado semanal por finca (igual
// que presupuestos_semana), no por línea de produccion_items.
//
// Cada fila de esta hoja ya trae su propio Año/Semana (columnas A/B) con
// numeración ISO real de cosecha (no el "año de campaña" del presupuesto),
// así que no hace falta derivar la fecha: se agrupa directo por
// Año+Semana+Finca tal como viene en la hoja.
import ExcelJS from 'exceljs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { enLotes } from './importarEscaleraExcel'

const NOMBRE_HOJA = 'BD Producción Diaria'
const FILA_INICIO_DATOS = 5
const COL_ANIO = 1
const COL_SEMANA = 2
const COL_FINCA = 5
const COL_CAJAS_RECHAZADAS = 11 // K: "Cajas Rechazadas" (calidad)
const COL_CAJAS_MANEJO = 12 // L: "Cajas Manejo"
const COL_CAJAS_20KG_REALES = 15 // O: "Cajas 20kg Reales" (= Cajas Procesadas × Factor Conversión)
const COL_CAJAS_20KG_EXPORTADAS = 16 // P: "Cajas 20kg Exportadas" (= Cajas Exportadas × Factor Conversión)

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

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
}

export interface FilaRechazoSemana {
  anio: number
  semana: number
  finca: string
  cajasRechazadasCalidad: number
  cajasRechazadasManejo: number
  cajas20kgRechazadas: number
}

export interface ResultadoImportacionRechazos {
  // Una entrada por finca+año+semana, más una entrada 'TOTAL' por cada
  // año+semana con la suma de todas las fincas del archivo.
  filas: FilaRechazoSemana[]
  totalRechazoCalidad: number
  totalRechazoManejo: number
  semanas: number
  fincasOmitidas: string[]
}

/** Agrupa por finca+año+semana (y además en 'TOTAL') las columnas K/L de
 * "BD Producción Diaria", sin tocar Supabase todavía. `fincasValidas` es el
 * catálogo real de fincas (useFincas) para mapear el texto de la hoja a su
 * nombre exacto; lo que no calce se reporta en `fincasOmitidas` y no se
 * suma a ninguna finca individual (sí al 'TOTAL', porque ese rechazo es
 * real y no hay por qué perderlo del consolidado). */
export function procesarLibroRechazos(workbook: ExcelJS.Workbook, fincasValidas: string[]): ResultadoImportacionRechazos {
  const sheet = workbook.worksheets.find((s) => s.name.trim() === NOMBRE_HOJA)
  if (!sheet) {
    throw new Error(`No se encontró la hoja "${NOMBRE_HOJA}" en este archivo.`)
  }

  const mapaFincas = new Map(fincasValidas.map((f) => [normalizar(f), f]))
  const fincasOmitidas = new Set<string>()
  const acumulado = new Map<string, FilaRechazoSemana>()

  function sumar(clave: string, finca: string, anio: number, semana: number, calidad: number, manejo: number, cajas20kg: number) {
    const acc = acumulado.get(clave) ?? { anio, semana, finca, cajasRechazadasCalidad: 0, cajasRechazadasManejo: 0, cajas20kgRechazadas: 0 }
    acc.cajasRechazadasCalidad += calidad
    acc.cajasRechazadasManejo += manejo
    acc.cajas20kgRechazadas += cajas20kg
    acumulado.set(clave, acc)
  }

  for (let fila = FILA_INICIO_DATOS; fila <= sheet.rowCount; fila++) {
    const row = sheet.getRow(fila)
    const anio = valorCelda(row.getCell(COL_ANIO))
    const semana = valorCelda(row.getCell(COL_SEMANA))
    const textoFinca = row.getCell(COL_FINCA).value
    if (anio === null || semana === null || typeof textoFinca !== 'string' || !textoFinca.trim()) continue

    const calidad = valorCelda(row.getCell(COL_CAJAS_RECHAZADAS)) ?? 0
    const manejo = valorCelda(row.getCell(COL_CAJAS_MANEJO)) ?? 0
    const cajas20kgReales = valorCelda(row.getCell(COL_CAJAS_20KG_REALES)) ?? 0
    const cajas20kgExportadas = valorCelda(row.getCell(COL_CAJAS_20KG_EXPORTADAS)) ?? 0
    const cajas20kgRechazadas = cajas20kgReales - cajas20kgExportadas

    sumar(`TOTAL-${anio}-${semana}`, 'TOTAL', anio, semana, calidad, manejo, cajas20kgRechazadas)

    const finca = mapaFincas.get(normalizar(textoFinca))
    if (!finca) {
      fincasOmitidas.add(textoFinca)
      continue
    }
    sumar(`${finca}-${anio}-${semana}`, finca, anio, semana, calidad, manejo, cajas20kgRechazadas)
  }

  const filas = [...acumulado.values()]
  const filasTotal = filas.filter((f) => f.finca === 'TOTAL')
  return {
    filas,
    totalRechazoCalidad: filasTotal.reduce((suma, f) => suma + f.cajasRechazadasCalidad, 0),
    totalRechazoManejo: filasTotal.reduce((suma, f) => suma + f.cajasRechazadasManejo, 0),
    semanas: filasTotal.length,
    fincasOmitidas: [...fincasOmitidas],
  }
}

export async function leerLibroExcel(file: File): Promise<ExcelJS.Workbook> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  return workbook
}

/** Guarda (upsert por año+semana+finca) el rechazo procesado, incluyendo el
 * 'TOTAL' consolidado. */
export async function guardarImportacionRechazos(
  supabase: SupabaseClient,
  resultado: ResultadoImportacionRechazos,
  userId: string,
): Promise<void> {
  const filasUpsert = resultado.filas.map((f) => ({
    anio: f.anio,
    semana: f.semana,
    finca: f.finca,
    cajas_rechazadas_calidad: f.cajasRechazadasCalidad,
    cajas_rechazadas_manejo: f.cajasRechazadasManejo,
    cajas_20kg_rechazadas: f.cajas20kgRechazadas,
    updated_by: userId,
  }))
  for (const lote of enLotes(filasUpsert, 500)) {
    const { error } = await supabase.from('rechazos_semana').upsert(lote, { onConflict: 'anio,semana,finca' })
    if (error) throw new Error(error.message)
  }
}
