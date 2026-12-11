// Carga, en el navegador, el histórico de "Registrar" (producciones /
// produccion_items) desde el Excel maestro de siempre ("BD Racimos Diario" +
// "BD Producción Diaria") — la app solo tiene datos reales desde que se
// empezó a usar, y este módulo rellena lo de antes sin tocar nunca una
// finca+fecha que ya tenga un registro guardado (ni las de antes de usar la
// app si ya se cargaron una vez, ni las capturadas a mano después). Mismo
// patrón de dos pasos que importarEscaleraExcel.ts/importarPlanDiaExcel.ts:
// procesar (sin escribir nada) -> vista previa -> confirmar y recién ahí
// guardar.
import ExcelJS from 'exceljs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fechaDeSemanaIso, getIsoWeek } from './isoWeek'
import { claveMarca, marcaBase } from './importarPlanDiaExcel'
import { enLotes } from './importarEscaleraExcel'
import { FINCAS_UNIFICADAS } from '../components/ProductionForm'
import { SEMANAS_RACIMO, type Referencia } from '../types/produccion'

const HOJA_RACIMOS = 'BD Racimos Diario'
const HOJA_ITEMS = 'BD Producción Diaria'
const FILA_INICIO_DATOS = 5

// BD Racimos Diario: una fila por día+finca.
const COL_R_ANIO = 1
const COL_R_SEMANA = 2
const COL_R_DIA = 3
const COL_R_FINCA = 4
const COLS_R_EDAD: Record<(typeof SEMANAS_RACIMO)[number], number> = { 7: 5, 8: 6, 9: 7, 10: 8, 11: 9, 12: 10 }
const COL_R_RECUSADOS = 13
const COL_R_CANASTILLAS = 19
const COL_R_FRUTA_NO_VENDIDA = 20
const COL_R_MANOS = 23

// BD Producción Diaria: una fila por día+finca+referencia.
const COL_I_ANIO = 1
const COL_I_SEMANA = 2
const COL_I_DIA = 3
const COL_I_FINCA = 5
const COL_I_REFERENCIA = 6
const COL_I_PESO_NETO = 9
const COL_I_CAJAS_PROCESADAS = 10
const COL_I_CAJAS_20KG = 15

const DIAS_ISO: Record<string, number> = {
  LUNES: 0,
  MARTES: 1,
  MIERCOLES: 2,
  JUEVES: 3,
  VIERNES: 4,
  SABADO: 5,
  DOMINGO: 6,
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
}

function valorTexto(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray((v as { richText: { text: string }[] }).richText)) {
      return (v as { richText: { text: string }[] }).richText.map((p) => p.text).join('')
    }
    if ('result' in v) return valorTexto((v as { result: ExcelJS.CellValue }).result)
  }
  return ''
}

function valorNumero(v: ExcelJS.CellValue): number | null {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && 'result' in v) {
    const r = (v as { result: ExcelJS.CellValue }).result
    return typeof r === 'number' ? r : null
  }
  return null
}

// Varias columnas del Excel que "deberían" ser enteras (racimos, canastillas,
// recusados) a veces traen un número con decimales — el propio archivo
// prorratea canastillas/racimos entre fincas cuando un mismo viaje se
// reparte entre varias. Las columnas de la app son `integer`, así que hay
// que redondear antes de guardar (y nunca mandar un negativo).
function valorEntero(v: ExcelJS.CellValue): number {
  const n = valorNumero(v)
  return n === null ? 0 : Math.max(0, Math.round(n))
}

/**
 * Año+Semana+Día(nombre) -> fecha de calendario, con numeración ISO (mismo
 * criterio que ya usa toda la app). Hay 6 filas en todo el archivo (semana
 * 14) con el texto "Domingo anterior": el domingo que cierra la semana
 * previa, anotado dentro del bloque de la semana siguiente — se resuelve
 * restándole un día al lunes de esa semana en vez de sumarle el índice de
 * domingo, así cae siempre en el domingo correcto sin importar el cruce de
 * año. Un nombre de día que no se reconoce devuelve null (la fila se omite).
 */
function fechaDeFila(anio: number, semana: number, diaTexto: string): string | null {
  const normalizado = normalizar(diaTexto)
  const esAnterior = normalizado.endsWith(' ANTERIOR')
  const nombreBase = esAnterior ? normalizado.slice(0, -' ANTERIOR'.length).trim() : normalizado
  const indice = DIAS_ISO[nombreBase]
  if (indice === undefined) return null
  return fechaDeSemanaIso(anio, semana, esAnterior ? -1 : indice)
}

export interface ItemRegistroImportado {
  referencia: string
  cantidad_cajas: number
  peso_neto_kg: number
  cajas_20kg: number
}

export interface GrupoRegistroImportado {
  finca: string
  fecha: string
  semana: number
  racimos_semana_7: number
  racimos_semana_8: number
  racimos_semana_9: number
  racimos_semana_10: number
  racimos_semana_11: number
  racimos_semana_12: number
  racimos_recusados: number
  canastillas: number
  fruta_no_vendida: number
  promedio_manos: number | null
  items: ItemRegistroImportado[]
}

export interface ResumenPorFincaImportada {
  finca: string
  dias: number
  items: number
  cajas: number
}

export interface ResultadoImportacionRegistro {
  porFinca: ResumenPorFincaImportada[]
  gruposNuevos: GrupoRegistroImportado[]
  totalCajasNuevas: number
  diasOmitidosPorExistente: number
  fincasOmitidas: string[]
  diasNoReconocidos: number
  referenciasOmitidas: string[]
  cajasReferenciasOmitidas: number
  itemsSinEncabezado: number
  cajasSinEncabezado: number
  itemsDeDiaExistente: number
}

/**
 * Procesa el libro ya cargado. No escribe nada en Supabase todavía, solo
 * arma el resultado para mostrarlo en la vista previa antes de confirmar.
 *
 * `fincaFechaExistentes` debe traer, en minúsculas tal cual vienen de
 * `producciones` (`${finca}|${fecha}`), todas las combinaciones finca+fecha
 * que YA tienen un registro guardado — nunca se tocan, así que ni se
 * incluyen en el resultado ni se cuentan como error, solo como diagnóstico.
 */
export function procesarLibroRegistroHistorico(
  workbook: ExcelJS.Workbook,
  fincasValidas: string[],
  referenciasValidas: Referencia[],
  fincaFechaExistentes: Set<string>,
): ResultadoImportacionRegistro {
  const mapaFincas = new Map(fincasValidas.map((f) => [normalizar(f), f]))
  const mapaReferencias = new Map<string, Referencia>()
  for (const r of referenciasValidas) {
    mapaReferencias.set(claveMarca(r.marca), r)
    mapaReferencias.set(claveMarca(marcaBase(r.marca)), r)
  }

  const sheetRacimos = workbook.getWorksheet(HOJA_RACIMOS)
  const sheetItems = workbook.getWorksheet(HOJA_ITEMS)
  if (!sheetRacimos || !sheetItems) {
    throw new Error(`No se encontraron las hojas "${HOJA_RACIMOS}" y "${HOJA_ITEMS}" en el archivo.`)
  }

  const grupos = new Map<string, GrupoRegistroImportado>()
  const fincasOmitidas = new Set<string>()
  const referenciasOmitidas = new Set<string>()
  const clavesYaExistentesVistas = new Set<string>()
  let diasOmitidosPorExistente = 0
  let diasNoReconocidos = 0

  // --- BD Racimos Diario: un header por fila ---
  for (let fila = FILA_INICIO_DATOS; fila <= sheetRacimos.rowCount; fila++) {
    const row = sheetRacimos.getRow(fila)
    const anio = valorNumero(row.getCell(COL_R_ANIO).value)
    const semana = valorNumero(row.getCell(COL_R_SEMANA).value)
    if (anio === null || semana === null) continue // fin de los datos reales (o fila del bloque auxiliar)

    const textoFinca = valorTexto(row.getCell(COL_R_FINCA).value).trim()
    const finca = mapaFincas.get(normalizar(textoFinca))
    if (!finca) {
      if (textoFinca) fincasOmitidas.add(textoFinca)
      continue
    }

    const diaTexto = valorTexto(row.getCell(COL_R_DIA).value)
    const fecha = fechaDeFila(anio, semana, diaTexto)
    if (!fecha) {
      diasNoReconocidos++
      continue
    }

    // GOLONDRINA NUEVA/VIEJA y LAS DELICIAS se unificaron en LAS
    // GOLONDRINAS/FLORIDA en la app antes de lo que el Excel cambió sus
    // propios nombres — si ese mismo día ya existe bajo el nombre unificado,
    // es el mismo registro real, no uno nuevo (ver FINCAS_UNIFICADAS_IMPORT
    // en ImportarRegistroHistoricoTab.tsx, donde se encontró y corrigió este
    // caso después de que la importación ya hubiera duplicado varias
    // semanas).
    const clave = `${finca}|${fecha}`
    const fincaUnificada = FINCAS_UNIFICADAS[finca]?.destino
    const claveUnificada = fincaUnificada ? `${fincaUnificada}|${fecha}` : null
    if (fincaFechaExistentes.has(clave) || (claveUnificada !== null && fincaFechaExistentes.has(claveUnificada))) {
      diasOmitidosPorExistente++
      clavesYaExistentesVistas.add(clave)
      continue
    }

    grupos.set(clave, {
      finca,
      fecha,
      semana: getIsoWeek(fecha),
      racimos_semana_7: valorEntero(row.getCell(COLS_R_EDAD[7]).value),
      racimos_semana_8: valorEntero(row.getCell(COLS_R_EDAD[8]).value),
      racimos_semana_9: valorEntero(row.getCell(COLS_R_EDAD[9]).value),
      racimos_semana_10: valorEntero(row.getCell(COLS_R_EDAD[10]).value),
      racimos_semana_11: valorEntero(row.getCell(COLS_R_EDAD[11]).value),
      racimos_semana_12: valorEntero(row.getCell(COLS_R_EDAD[12]).value),
      racimos_recusados: valorEntero(row.getCell(COL_R_RECUSADOS).value),
      canastillas: valorEntero(row.getCell(COL_R_CANASTILLAS).value),
      fruta_no_vendida: valorEntero(row.getCell(COL_R_FRUTA_NO_VENDIDA).value),
      promedio_manos: valorNumero(row.getCell(COL_R_MANOS).value),
      items: [],
    })
  }

  // --- BD Producción Diaria: las líneas de cajas de cada header ya aceptado ---
  let itemsSinEncabezado = 0
  let cajasSinEncabezado = 0
  let itemsDeDiaExistente = 0
  let cajasReferenciasOmitidas = 0
  for (let fila = FILA_INICIO_DATOS; fila <= sheetItems.rowCount; fila++) {
    const row = sheetItems.getRow(fila)
    const anio = valorNumero(row.getCell(COL_I_ANIO).value)
    const semana = valorNumero(row.getCell(COL_I_SEMANA).value)
    if (anio === null || semana === null) continue

    const textoFinca = valorTexto(row.getCell(COL_I_FINCA).value).trim()
    const finca = mapaFincas.get(normalizar(textoFinca))
    if (!finca) continue // ya quedó contabilizada (o no) al leer el header de esa finca+fecha

    const diaTexto = valorTexto(row.getCell(COL_I_DIA).value)
    const fecha = fechaDeFila(anio, semana, diaTexto)
    if (!fecha) continue

    // `cantidad_cajas` es entera en la base de datos; el Excel a veces trae
    // decimales cuando un mismo viaje se reparte entre varias fincas.
    const cantidadCajasExcel = valorNumero(row.getCell(COL_I_CAJAS_PROCESADAS).value)
    if (cantidadCajasExcel === null) continue
    const cantidadCajas = Math.round(cantidadCajasExcel)
    if (cantidadCajas <= 0) continue

    // La referencia se valida SIEMPRE, sea o no un día nuevo — si no, un día
    // que ya se importó antes nunca vuelve a revisarse en una re-subida
    // posterior, y un problema real de catálogo (una marca que al
    // catálogo vivo de Supabase le falte, por ejemplo) quedaría escondido
    // para siempre detrás de "ya existe".
    const textoReferencia = valorTexto(row.getCell(COL_I_REFERENCIA).value).trim()
    const referencia = mapaReferencias.get(claveMarca(textoReferencia)) ?? mapaReferencias.get(claveMarca(marcaBase(textoReferencia))) ?? null
    if (!referencia) {
      if (textoReferencia) referenciasOmitidas.add(textoReferencia)
      cajasReferenciasOmitidas += cantidadCajas
      continue
    }

    const clave = `${finca}|${fecha}`
    const grupo = grupos.get(clave)
    if (!grupo) {
      // O ya existía en la app (se dejó fuera a propósito: estas líneas NO
      // se pierden, son del registro que ya está guardado), o no vino en "BD
      // Racimos Diario" para empezar — se cuentan por separado para que la
      // vista previa no mezcle "esperado" con "raro".
      if (clavesYaExistentesVistas.has(clave)) {
        itemsDeDiaExistente++
      } else {
        itemsSinEncabezado++
        cajasSinEncabezado += cantidadCajas
      }
      continue
    }

    const pesoNeto = valorNumero(row.getCell(COL_I_PESO_NETO).value) ?? referencia.peso_neto_kg
    const cajas20kg = valorNumero(row.getCell(COL_I_CAJAS_20KG).value) ?? cantidadCajas * referencia.factor_conversion

    grupo.items.push({
      referencia: referencia.marca,
      cantidad_cajas: cantidadCajas,
      peso_neto_kg: pesoNeto,
      cajas_20kg: cajas20kg,
    })
  }

  const gruposNuevos = [...grupos.values()]
  const porFincaMap = new Map<string, ResumenPorFincaImportada>()
  let totalCajasNuevas = 0
  for (const g of gruposNuevos) {
    const r = porFincaMap.get(g.finca) ?? { finca: g.finca, dias: 0, items: 0, cajas: 0 }
    const cajasDia = g.items.reduce((s, it) => s + it.cantidad_cajas, 0)
    r.dias++
    r.items += g.items.length
    r.cajas += cajasDia
    totalCajasNuevas += cajasDia
    porFincaMap.set(g.finca, r)
  }

  return {
    porFinca: [...porFincaMap.values()].sort((a, b) => a.finca.localeCompare(b.finca)),
    gruposNuevos,
    totalCajasNuevas,
    diasOmitidosPorExistente,
    fincasOmitidas: [...fincasOmitidas],
    diasNoReconocidos,
    referenciasOmitidas: [...referenciasOmitidas],
    cajasReferenciasOmitidas,
    itemsSinEncabezado,
    cajasSinEncabezado,
    itemsDeDiaExistente,
  }
}

export interface CajasExcelPorFincaSemana {
  finca: string
  semana: number
  cajas: number
}

/**
 * Suma, por finca+semana (ISO), las "Cajas Procesadas" de TODA la hoja "BD
 * Producción Diaria" — sin filtrar por si ese día ya existe en la app ni por
 * si la referencia calza con el catálogo. Es la misma cuenta que haría un
 * humano sumando la columna a mano en Excel, para poder comparar contra lo
 * que de verdad quedó guardado en `producciones`/`produccion_items` y
 * encontrar en qué finca+semana está la diferencia (solo lectura, no toca
 * la base de datos).
 */
export function calcularCajasExcelPorFincaSemana(
  workbook: ExcelJS.Workbook,
  fincasValidas: string[],
): CajasExcelPorFincaSemana[] {
  const mapaFincas = new Map(fincasValidas.map((f) => [normalizar(f), f]))
  const sheetItems = workbook.getWorksheet(HOJA_ITEMS)
  if (!sheetItems) throw new Error(`No se encontró la hoja "${HOJA_ITEMS}" en el archivo.`)

  const totales = new Map<string, number>()
  for (let fila = FILA_INICIO_DATOS; fila <= sheetItems.rowCount; fila++) {
    const row = sheetItems.getRow(fila)
    const anio = valorNumero(row.getCell(COL_I_ANIO).value)
    const semanaExcel = valorNumero(row.getCell(COL_I_SEMANA).value)
    if (anio === null || semanaExcel === null) continue

    const textoFinca = valorTexto(row.getCell(COL_I_FINCA).value).trim()
    const finca = mapaFincas.get(normalizar(textoFinca))
    if (!finca) continue

    const diaTexto = valorTexto(row.getCell(COL_I_DIA).value)
    const fecha = fechaDeFila(anio, semanaExcel, diaTexto)
    if (!fecha) continue

    const cantidadCajasExcel = valorNumero(row.getCell(COL_I_CAJAS_PROCESADAS).value)
    if (cantidadCajasExcel === null) continue
    const cantidadCajas = Math.round(cantidadCajasExcel)
    if (cantidadCajas <= 0) continue

    // Mismo alias de finca unificada que usa `calcularItemsExcelPorFincaFechaMarca`
    // (ver comentario ahí) — pero solo a partir de `fechaCorte`: antes de esa
    // fecha, GOLONDRINA VIEJA/NUEVA y LAS GOLONDRINAS eran fincas de verdad
    // separadas (cada una con su propia producción), así que fusionar la
    // clave ahí sería mezclar dos totales reales distintos.
    const unificacion = FINCAS_UNIFICADAS[finca]
    const fincaClave = unificacion && fecha >= unificacion.fechaCorte ? unificacion.destino : finca
    const clave = `${fincaClave}|${getIsoWeek(fecha)}`
    totales.set(clave, (totales.get(clave) ?? 0) + cantidadCajas)
  }

  return [...totales.entries()].map(([clave, cajas]) => {
    const [finca, semanaTexto] = clave.split('|')
    return { finca, semana: Number(semanaTexto), cajas }
  })
}

export interface Cajas20kgExcelPorMarca {
  marca: string
  cajas20kg: number
}

export interface ResultadoCajas20kgExcel {
  porMarca: Cajas20kgExcelPorMarca[]
  sinMatch: { texto: string; cajas20kg: number }[]
}

/**
 * Suma, por marca (referencia ya normalizada contra el catálogo), las
 * "Cajas 20kg Reales" de TODA la hoja "BD Producción Diaria" — sin filtrar
 * por si ese día ya existe en la app. Mismo criterio de cajas_20kg que usa
 * `procesarLibroRegistroHistorico`: se toma el valor del Excel tal cual, y
 * solo si esa celda viene vacía se calcula cajas procesadas × factor de
 * conversión del catálogo. Solo lectura, para comparar contra
 * produccion_items y encontrar en qué marca está cualquier diferencia.
 */
export function calcularCajas20kgExcelPorMarca(
  workbook: ExcelJS.Workbook,
  referenciasValidas: Referencia[],
): ResultadoCajas20kgExcel {
  const mapaReferencias = new Map<string, Referencia>()
  for (const r of referenciasValidas) {
    mapaReferencias.set(claveMarca(r.marca), r)
    mapaReferencias.set(claveMarca(marcaBase(r.marca)), r)
  }
  const sheetItems = workbook.getWorksheet(HOJA_ITEMS)
  if (!sheetItems) throw new Error(`No se encontró la hoja "${HOJA_ITEMS}" en el archivo.`)

  const totalesPorMarca = new Map<string, number>()
  const totalesSinMatch = new Map<string, number>()
  for (let fila = FILA_INICIO_DATOS; fila <= sheetItems.rowCount; fila++) {
    const row = sheetItems.getRow(fila)
    const anio = valorNumero(row.getCell(COL_I_ANIO).value)
    const semanaExcel = valorNumero(row.getCell(COL_I_SEMANA).value)
    if (anio === null || semanaExcel === null) continue

    const cantidadCajasExcel = valorNumero(row.getCell(COL_I_CAJAS_PROCESADAS).value)
    if (cantidadCajasExcel === null) continue
    const cantidadCajas = Math.round(cantidadCajasExcel)
    if (cantidadCajas <= 0) continue

    const textoReferencia = valorTexto(row.getCell(COL_I_REFERENCIA).value).trim()
    const referencia =
      mapaReferencias.get(claveMarca(textoReferencia)) ?? mapaReferencias.get(claveMarca(marcaBase(textoReferencia))) ?? null

    const cajas20kg = valorNumero(row.getCell(COL_I_CAJAS_20KG).value) ?? cantidadCajas * (referencia?.factor_conversion ?? 0)

    if (!referencia) {
      if (textoReferencia) totalesSinMatch.set(textoReferencia, (totalesSinMatch.get(textoReferencia) ?? 0) + cajas20kg)
      continue
    }

    totalesPorMarca.set(referencia.marca, (totalesPorMarca.get(referencia.marca) ?? 0) + cajas20kg)
  }

  return {
    porMarca: [...totalesPorMarca.entries()].map(([marca, cajas20kg]) => ({ marca, cajas20kg })),
    sinMatch: [...totalesSinMatch.entries()].map(([texto, cajas20kg]) => ({ texto, cajas20kg })),
  }
}

export interface ItemExcelPorClave {
  finca: string
  fecha: string
  marca: string
  cantidadCajas: number
  cajas20kg: number
}

/**
 * Como `calcularCajas20kgExcelPorMarca`, pero agrupado por finca+fecha+marca
 * en vez de solo marca — el nivel de detalle que sí deja encontrar, línea
 * por línea, exactamente qué día/finca/marca tiene una diferencia (y no
 * solo "en qué marca", que mezcla todo el año). Mismo criterio de
 * cajas_20kg y de match de finca/referencia que usa
 * `procesarLibroRegistroHistorico`. Solo lectura.
 */
export function calcularItemsExcelPorFincaFechaMarca(
  workbook: ExcelJS.Workbook,
  fincasValidas: string[],
  referenciasValidas: Referencia[],
): ItemExcelPorClave[] {
  const mapaFincas = new Map(fincasValidas.map((f) => [normalizar(f), f]))
  const mapaReferencias = new Map<string, Referencia>()
  for (const r of referenciasValidas) {
    mapaReferencias.set(claveMarca(r.marca), r)
    mapaReferencias.set(claveMarca(marcaBase(r.marca)), r)
  }
  const sheetItems = workbook.getWorksheet(HOJA_ITEMS)
  if (!sheetItems) throw new Error(`No se encontró la hoja "${HOJA_ITEMS}" en el archivo.`)

  const totales = new Map<string, { finca: string; fecha: string; marca: string; cantidadCajas: number; cajas20kg: number }>()
  for (let fila = FILA_INICIO_DATOS; fila <= sheetItems.rowCount; fila++) {
    const row = sheetItems.getRow(fila)
    const anio = valorNumero(row.getCell(COL_I_ANIO).value)
    const semanaExcel = valorNumero(row.getCell(COL_I_SEMANA).value)
    if (anio === null || semanaExcel === null) continue

    const textoFinca = valorTexto(row.getCell(COL_I_FINCA).value).trim()
    const finca = mapaFincas.get(normalizar(textoFinca))
    if (!finca) continue

    const diaTexto = valorTexto(row.getCell(COL_I_DIA).value)
    const fecha = fechaDeFila(anio, semanaExcel, diaTexto)
    if (!fecha) continue

    const cantidadCajasExcel = valorNumero(row.getCell(COL_I_CAJAS_PROCESADAS).value)
    if (cantidadCajasExcel === null) continue
    const cantidadCajas = Math.round(cantidadCajasExcel)
    if (cantidadCajas <= 0) continue

    const textoReferencia = valorTexto(row.getCell(COL_I_REFERENCIA).value).trim()
    const referencia =
      mapaReferencias.get(claveMarca(textoReferencia)) ?? mapaReferencias.get(claveMarca(marcaBase(textoReferencia))) ?? null
    if (!referencia) continue

    const cajas20kg = valorNumero(row.getCell(COL_I_CAJAS_20KG).value) ?? cantidadCajas * referencia.factor_conversion

    // Si el Excel todavía usa el nombre viejo de la finca (de antes de la
    // unificación a mitad de año), se agrupa bajo el nombre nuevo a partir de
    // `fechaCorte`: en la app (`producciones.finca`) esos días ya quedaron
    // guardados con el nombre unificado, así que comparar con el nombre
    // viejo literal siempre daría "Cajas app: 0" aunque el dato sí esté,
    // solo que bajo otro nombre. Antes de `fechaCorte` NO se unifica: ahí
    // eran fincas de verdad separadas, con producción propia cada una.
    const unificacion = FINCAS_UNIFICADAS[finca]
    const fincaClave = unificacion && fecha >= unificacion.fechaCorte ? unificacion.destino : finca
    const clave = `${fincaClave}|${fecha}|${referencia.marca}`
    const existente = totales.get(clave) ?? { finca: fincaClave, fecha, marca: referencia.marca, cantidadCajas: 0, cajas20kg: 0 }
    existente.cantidadCajas += cantidadCajas
    existente.cajas20kg += cajas20kg
    totales.set(clave, existente)
  }

  return [...totales.values()]
}

export async function leerLibroExcelRegistro(file: File): Promise<ExcelJS.Workbook> {
  const buffer = await file.arrayBuffer()
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  return workbook
}

/**
 * Escribe en Supabase lo ya procesado. Nunca usa upsert: el punto de este
 * módulo es precisamente no tocar nada que ya exista (eso ya se filtró en
 * `procesarLibroRegistroHistorico` vía `fincaFechaExistentes`), así que cada
 * grupo es un insert nuevo tanto en `producciones` como en
 * `produccion_items`.
 */
export async function guardarImportacionRegistroHistorico(
  supabase: SupabaseClient,
  resultado: ResultadoImportacionRegistro,
  userId: string,
  onProgreso?: (mensaje: string) => void,
): Promise<void> {
  // Un solo día con un dato raro (ver el redondeo de más arriba: ya pasó una
  // vez con un decimal en canastillas) NO debe cortar el resto de la
  // importación a medias — se sigue con los demás días y, si algo falló, se
  // avisa todo junto al final. Así nunca queda "la mitad del año sí, la
  // mitad no" por un solo renglón problemático.
  let hechos = 0
  const fallos: string[] = []
  for (const grupo of resultado.gruposNuevos) {
    const { data, error } = await supabase
      .from('producciones')
      .insert({
        user_id: userId,
        fecha: grupo.fecha,
        semana: grupo.semana,
        finca: grupo.finca,
        racimos_semana_7: grupo.racimos_semana_7,
        racimos_semana_8: grupo.racimos_semana_8,
        racimos_semana_9: grupo.racimos_semana_9,
        racimos_semana_10: grupo.racimos_semana_10,
        racimos_semana_11: grupo.racimos_semana_11,
        racimos_semana_12: grupo.racimos_semana_12,
        racimos_recusados: grupo.racimos_recusados,
        canastillas: grupo.canastillas,
        fruta_no_vendida: grupo.fruta_no_vendida,
        promedio_manos: grupo.promedio_manos,
      })
      .select('id')
      .single()
    if (error) {
      fallos.push(`${grupo.finca} ${grupo.fecha}: ${error.message}`)
      continue
    }

    if (grupo.items.length > 0) {
      const items = grupo.items.map((it) => ({ ...it, produccion_id: data.id }))
      let errorItems: { message: string } | null = null
      for (const lote of enLotes(items, 500)) {
        const { error: errorLote } = await supabase.from('produccion_items').insert(lote)
        if (errorLote) {
          errorItems = errorLote
          break
        }
      }
      if (errorItems) {
        fallos.push(`${grupo.finca} ${grupo.fecha} (cajas): ${errorItems.message}`)
        continue
      }
    }

    hechos++
    if (hechos % 25 === 0 || hechos === resultado.gruposNuevos.length) {
      onProgreso?.(`Guardados ${hechos.toLocaleString('es')} de ${resultado.gruposNuevos.length.toLocaleString('es')} día(s)...`)
    }
  }

  if (fallos.length > 0) {
    const detalle = fallos.slice(0, 15).join('\n')
    const resto = fallos.length > 15 ? `\n...y ${fallos.length - 15} más.` : ''
    throw new Error(
      `Se guardaron ${hechos.toLocaleString('es')} día(s), pero ${fallos.length.toLocaleString('es')} fallaron. ` +
        `Vuelve a subir el mismo archivo para reintentar solo esos (los que ya se guardaron no se tocan):\n${detalle}${resto}`,
    )
  }

  onProgreso?.('Listo.')
}
