// Lee, en el navegador, el Excel semanal de "Alineación de Cajas" (el aviso
// de corte: una tabla por día de la semana, finca × referencia, con la
// cantidad de pallets pedidos), y lo convierte en filas listas para guardar
// en `planes_dia`/`plan_dia_items`. No asume un nombre de hoja ni una
// posición de fila/columna fija — detecta la tabla buscando, en cada hoja,
// una fila con al menos 2 celdas que digan un nombre de día de la semana
// (Lunes, Martes, ...), y a partir de ahí deriva todo lo demás (columna
// "FINCAS", bloques de día, fila "TOTALES" como fin de las filas de finca,
// fila "FECHA" para la fecha real de cada bloque) — así sigue funcionando
// aunque cambie cuántas fincas o cuántas referencias trae una semana dada.
import ExcelJS from 'exceljs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { enLotes } from './importarEscaleraExcel'
import { getIsoWeek, getIsoYear } from './isoWeek'
import type { Referencia } from '../types/produccion'

const DIAS_SEMANA = ['DOMINGO', 'LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO']

// Dos de las fincas del aviso de corte vienen abreviadas y no calzan tal
// cual con el catálogo de fincas de la app.
const ALIAS_FINCA: Record<string, string> = {
  'D. ESTHER': 'DILIA ESTHER',
  'G.MERCEDES': 'GLORIA MERCEDES',
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
}

function diaDeTexto(texto: string): string | null {
  const norm = normalizar(texto)
  return DIAS_SEMANA.find((d) => norm.includes(d)) ?? null
}

// Para comparar códigos de marca: además de acentos/mayúsculas, quita todo
// signo de puntuación (punto, coma, guion, espacio...) — así "CODOR13X1.3"
// y "CODOR13X1,3" (punto o coma como separador decimal, según de dónde
// venga el archivo) calzan igual, sin importar cuál haya usado quien
// armó el Excel.
export function claveMarca(texto: string): string {
  return normalizar(texto).replace(/[^A-Z0-9]/g, '')
}

// Recorta un sufijo final de "cuántas cajas trae el pallet" — "X 55"/"x 54"
// como lo escribe el Excel, o "V1"/"V2" como lo escribe a veces el propio
// catálogo (misma idea, otra convención) — para quedarse con el código
// base de la marca. Se aplica a los DOS lados al comparar (ver
// `mapaReferencias` más abajo): ni el Excel ni el catálogo tienen por qué
// usar el mismo sufijo para la misma marca.
export function marcaBase(texto: string): string {
  return texto.trim().replace(/\s+(?:[xX]\s*\d+(?:[.,]\d+)?|[vV]\d+)\s*$/, '').trim()
}

function valorTexto(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (v instanceof Date) return ''
  if (typeof v === 'object') {
    if ('richText' in v && Array.isArray((v as { richText: { text: string }[] }).richText)) {
      return (v as { richText: { text: string }[] }).richText.map((p) => p.text).join('')
    }
    if ('result' in v) return valorTexto((v as { result: ExcelJS.CellValue }).result)
  }
  return ''
}

// Acepta tanto un número tecleado como el resultado cacheado de una
// fórmula (una suma simple dentro de la misma fila es algo real ya
// decidido para esa semana, no una proyección a futuro).
function valorNumero(v: ExcelJS.CellValue): number | null {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && 'result' in v) {
    const r = (v as { result: ExcelJS.CellValue }).result
    return typeof r === 'number' ? r : null
  }
  return null
}

function valorFecha(v: ExcelJS.CellValue): string | null {
  if (v instanceof Date) {
    const anio = v.getUTCFullYear()
    const mes = String(v.getUTCMonth() + 1).padStart(2, '0')
    const dia = String(v.getUTCDate()).padStart(2, '0')
    return `${anio}-${mes}-${dia}`
  }
  if (v && typeof v === 'object' && 'result' in v) return valorFecha((v as { result: ExcelJS.CellValue }).result)
  return null
}

function resolverFinca(textoExcel: string, mapaFincas: Map<string, string>, aliasNormalizado: Map<string, string>): string | null {
  const candidato = aliasNormalizado.get(normalizar(textoExcel)) ?? textoExcel
  return mapaFincas.get(normalizar(candidato)) ?? null
}

export interface FilaPlanDiaImportada {
  finca: string
  fecha: string
  referencia: string
  pallets: number
  cajas: number
}

export interface FilaResumenSemanalImportada {
  finca: string
  referencia: string
  pallets: number
  cajas: number
  cajas20kg: number
}

export interface ResumenSemanalImportado {
  anio: number
  semana: number
  filas: FilaResumenSemanalImportada[]
}

export interface ResultadoImportacionPlanDia {
  hoja: string
  filas: FilaPlanDiaImportada[]
  fechasDetectadas: string[]
  fincasOmitidas: string[]
  columnasOmitidas: string[]
  // El mismo Excel trae, a la derecha de los bloques de día, el
  // consolidado de la semana completa (suma de lo programado día a día)
  // por finca y marca — eso alimenta el Plan semanal (planes_semana/
  // plan_items), no el Plan Diario. Null si esa tabla no se encontró.
  resumenSemanal: ResumenSemanalImportado | null
}

function intentarHoja(
  sheet: ExcelJS.Worksheet,
  mapaFincas: Map<string, string>,
  aliasNormalizado: Map<string, string>,
  mapaReferencias: Map<string, Referencia>,
): ResultadoImportacionPlanDia | null {
  let filaDias = -1
  const maxFilaBusqueda = Math.min(sheet.rowCount, 50)
  for (let fila = 1; fila <= maxFilaBusqueda; fila++) {
    let coincidencias = 0
    sheet.getRow(fila).eachCell({ includeEmpty: false }, (cell) => {
      if (diaDeTexto(valorTexto(cell.value))) coincidencias++
    })
    if (coincidencias >= 2) {
      filaDias = fila
      break
    }
  }
  if (filaDias === -1) return null

  const etiquetas: { col: number; texto: string }[] = []
  sheet.getRow(filaDias).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const texto = valorTexto(cell.value).trim()
    if (texto) etiquetas.push({ col: colNumber, texto })
  })
  etiquetas.sort((a, b) => a.col - b.col)

  const colFinca = etiquetas.find((e) => normalizar(e.texto) === 'FINCAS')?.col
  if (!colFinca) return null

  const bloques: { dia: string; colInicio: number; colFin: number }[] = []
  for (let i = 0; i < etiquetas.length; i++) {
    const dia = diaDeTexto(etiquetas[i].texto)
    if (!dia) continue
    const colFin = i + 1 < etiquetas.length ? etiquetas[i + 1].col - 1 : sheet.columnCount
    bloques.push({ dia, colInicio: etiquetas[i].col, colFin })
  }
  if (bloques.length === 0) return null

  // El bloque de resumen semanal ("TOTAL PALLETS ALINEADOS SEMANA #N") no
  // es un bloque de día — el número de semana varía, así que se busca por
  // el prefijo fijo del título, no por el texto completo.
  const etiquetaResumen = etiquetas.find((e) => normalizar(e.texto).startsWith('TOTAL PALLETS'))

  const filaMarcas = filaDias + 1

  let filaTotales = -1
  const filasFinca: number[] = []
  for (let fila = filaMarcas + 1; fila <= sheet.rowCount; fila++) {
    const texto = valorTexto(sheet.getCell(fila, colFinca).value).trim()
    if (!texto) continue
    if (normalizar(texto) === 'TOTALES') {
      filaTotales = fila
      break
    }
    filasFinca.push(fila)
  }
  if (filaTotales === -1 || filasFinca.length === 0) return null

  let filaFecha = -1
  for (let fila = filaTotales + 1; fila <= Math.min(filaTotales + 5, sheet.rowCount); fila++) {
    if (normalizar(valorTexto(sheet.getCell(fila, colFinca).value)) === 'FECHA') {
      filaFecha = fila
      break
    }
  }
  if (filaFecha === -1) return null

  const fincasOmitidas = new Set<string>()
  const columnasOmitidas = new Set<string>()
  const fechasDetectadas = new Set<string>()
  const filas: FilaPlanDiaImportada[] = []
  const fechaPorDia: { dia: string; fecha: string }[] = []

  for (const bloque of bloques) {
    let fecha: string | null = null
    for (let col = bloque.colInicio; col <= bloque.colFin && !fecha; col++) {
      fecha = valorFecha(sheet.getCell(filaFecha, col).value)
    }
    if (!fecha) continue // sin fecha real no se guarda este bloque, no se inventa
    fechasDetectadas.add(fecha)
    fechaPorDia.push({ dia: bloque.dia, fecha })

    const columnasMarca: { col: number; referencia: Referencia | null; textoOriginal: string }[] = []
    for (let col = bloque.colInicio; col <= bloque.colFin; col++) {
      const textoOriginal = valorTexto(sheet.getCell(filaMarcas, col).value).trim()
      if (!textoOriginal) continue
      // Algunas marcas del catálogo SÍ incluyen el "x NN" como parte del
      // nombre (lo usan para distinguir variantes que solo se diferencian
      // en cuántas cajas trae el pallet) — primero se intenta calzar el
      // texto tal cual viene en el Excel, y solo si no existe así se
      // recorta el sufijo e intenta con el código base.
      const referencia = mapaReferencias.get(claveMarca(textoOriginal)) ?? mapaReferencias.get(claveMarca(marcaBase(textoOriginal))) ?? null
      if (!referencia) columnasOmitidas.add(textoOriginal)
      columnasMarca.push({ col, referencia, textoOriginal })
    }

    for (const filaIdx of filasFinca) {
      const textoFinca = valorTexto(sheet.getCell(filaIdx, colFinca).value).trim()
      if (!textoFinca) continue
      const finca = resolverFinca(textoFinca, mapaFincas, aliasNormalizado)
      if (!finca) {
        fincasOmitidas.add(textoFinca)
        continue
      }
      for (const cm of columnasMarca) {
        if (!cm.referencia) continue
        const pallets = valorNumero(sheet.getCell(filaIdx, cm.col).value)
        if (pallets === null) continue
        filas.push({
          finca,
          fecha,
          referencia: cm.referencia.marca,
          pallets,
          cajas: Math.round(pallets * cm.referencia.cajas_pallet),
        })
      }
    }
  }

  // Resumen semanal: mismas filas de finca, pero en el bloque de columnas
  // del "TOTAL PALLETS ALINEADOS..." — ahí no hay un bloque siguiente que
  // marque dónde terminan las marcas, así que se corta en la primera
  // columna en blanco o en la primera que diga "TOTAL ..." (TOTAL
  // PALLETS/TOTAL CAJAS/TOTAL CAJAS 20K: los 3 totales que le siguen a las
  // marcas en esa misma fila).
  let resumenSemanal: ResumenSemanalImportado | null = null
  if (etiquetaResumen) {
    const columnasMarcaResumen: { col: number; referencia: Referencia | null }[] = []
    for (let col = etiquetaResumen.col; col <= sheet.columnCount; col++) {
      const textoOriginal = valorTexto(sheet.getCell(filaMarcas, col).value).trim()
      if (!textoOriginal || normalizar(textoOriginal).startsWith('TOTAL ')) break
      const referencia =
        mapaReferencias.get(claveMarca(textoOriginal)) ?? mapaReferencias.get(claveMarca(marcaBase(textoOriginal))) ?? null
      if (!referencia) columnasOmitidas.add(textoOriginal)
      columnasMarcaResumen.push({ col, referencia })
    }

    const filasResumen: FilaResumenSemanalImportada[] = []
    for (const filaIdx of filasFinca) {
      const textoFinca = valorTexto(sheet.getCell(filaIdx, colFinca).value).trim()
      if (!textoFinca) continue
      const finca = resolverFinca(textoFinca, mapaFincas, aliasNormalizado)
      if (!finca) continue // ya quedó en fincasOmitidas al procesar los bloques de día
      for (const cm of columnasMarcaResumen) {
        if (!cm.referencia) continue
        const pallets = valorNumero(sheet.getCell(filaIdx, cm.col).value)
        if (pallets === null) continue
        filasResumen.push({
          finca,
          referencia: cm.referencia.marca,
          pallets,
          cajas: Math.round(pallets * cm.referencia.cajas_pallet),
          cajas20kg: Math.round(pallets * cm.referencia.cajas_pallet * cm.referencia.factor_conversion * 100) / 100,
        })
      }
    }

    // La semana/año se toma de la fecha del bloque "LUNES" (ancla segura:
    // nunca queda partida entre dos semanas ISO); si no se encontró ese
    // bloque, se usa cualquier otra fecha detectada.
    const fechaAncla = fechaPorDia.find((d) => d.dia === 'LUNES')?.fecha ?? fechaPorDia[0]?.fecha ?? null
    if (fechaAncla && filasResumen.length > 0) {
      resumenSemanal = { anio: getIsoYear(fechaAncla), semana: getIsoWeek(fechaAncla), filas: filasResumen }
    }
  }

  return {
    hoja: sheet.name,
    filas,
    fechasDetectadas: [...fechasDetectadas].sort(),
    fincasOmitidas: [...fincasOmitidas],
    columnasOmitidas: [...columnasOmitidas],
    resumenSemanal,
  }
}

/**
 * Procesa el libro ya cargado buscando la hoja con la tabla de
 * "Alineación de Cajas" (no asume nombre de hoja ni posiciones fijas — ver
 * comentario de arriba). No escribe nada en Supabase todavía, solo arma el
 * resultado para mostrarlo de vista previa antes de confirmar.
 */
export function procesarLibroPlanDia(workbook: ExcelJS.Workbook, fincasValidas: string[], referenciasValidas: Referencia[]): ResultadoImportacionPlanDia {
  const mapaFincas = new Map(fincasValidas.map((f) => [normalizar(f), f]))
  const aliasNormalizado = new Map(Object.entries(ALIAS_FINCA).map(([k, v]) => [normalizar(k), v]))
  // Se registra cada marca del catálogo tanto por su texto literal como por
  // su código base (sin el "X 55"/"V1" que a veces trae el propio
  // catálogo) — así calza sin importar qué convención de sufijo use cada
  // lado para la misma marca.
  const mapaReferencias = new Map<string, Referencia>()
  for (const r of referenciasValidas) {
    mapaReferencias.set(claveMarca(r.marca), r)
    mapaReferencias.set(claveMarca(marcaBase(r.marca)), r)
  }

  for (const sheet of workbook.worksheets) {
    const resultado = intentarHoja(sheet, mapaFincas, aliasNormalizado, mapaReferencias)
    if (resultado) return resultado
  }

  throw new Error(
    'No se encontró en el Excel una tabla con los días de la semana (Lunes, Martes, ...). ¿Es el archivo de "Alineación de Cajas"?',
  )
}

/**
 * Escribe en Supabase lo ya procesado: primero asegura (upsert) las
 * cabeceras `planes_dia` por cada combinación finca+fecha encontrada, y con
 * los ids que devuelve ese mismo upsert arma el upsert de
 * `plan_dia_items` — nunca duplica, siempre actualiza si se vuelve a subir
 * el mismo archivo.
 */
export async function guardarImportacionPlanDia(
  supabase: SupabaseClient,
  resultado: ResultadoImportacionPlanDia,
  userId: string,
  onProgreso?: (mensaje: string) => void,
): Promise<void> {
  const porFincaFecha = new Map<string, { finca: string; fecha: string; items: FilaPlanDiaImportada[] }>()
  for (const f of resultado.filas) {
    const clave = `${f.finca}::${f.fecha}`
    const grupo = porFincaFecha.get(clave) ?? { finca: f.finca, fecha: f.fecha, items: [] }
    grupo.items.push(f)
    porFincaFecha.set(clave, grupo)
  }
  const grupos = [...porFincaFecha.values()]

  if (grupos.length > 0) {
    onProgreso?.(`Guardando el plan de ${grupos.length} combinación(es) finca/fecha...`)
    const idPorFincaFecha = new Map<string, string>()
    const headerRows = grupos.map((g) => ({ finca: g.finca, fecha: g.fecha, user_id: userId }))
    for (const lote of enLotes(headerRows, 500)) {
      const { data, error } = await supabase.from('planes_dia').upsert(lote, { onConflict: 'finca,fecha' }).select('id, finca, fecha')
      if (error) throw new Error(`planes_dia: ${error.message}`)
      for (const fila of data ?? []) idPorFincaFecha.set(`${fila.finca}::${fila.fecha}`, fila.id)
    }

    const itemsUpsert: { plan_id: string; referencia: string; pallets_plan: number; cajas_plan: number }[] = []
    for (const g of grupos) {
      const planId = idPorFincaFecha.get(`${g.finca}::${g.fecha}`)
      if (!planId) continue
      for (const item of g.items) {
        itemsUpsert.push({ plan_id: planId, referencia: item.referencia, pallets_plan: item.pallets, cajas_plan: item.cajas })
      }
    }
    onProgreso?.(`Guardando ${itemsUpsert.length} línea(s) de plan diario...`)
    for (const lote of enLotes(itemsUpsert, 500)) {
      const { error } = await supabase.from('plan_dia_items').upsert(lote, { onConflict: 'plan_id,referencia' })
      if (error) throw new Error(`plan_dia_items: ${error.message}`)
    }
  }

  if (resultado.resumenSemanal && resultado.resumenSemanal.filas.length > 0) {
    await guardarResumenSemanal(supabase, resultado.resumenSemanal, userId, onProgreso)
  }

  onProgreso?.('Listo.')
}

/**
 * Guarda el consolidado semanal (suma de todo lo programado día a día, por
 * finca y marca) en el Plan general (`planes_semana`/`plan_items`) — mismo
 * flujo de dos pasos que ya usa `guardarTodo()` en `PlanGeneralPage.tsx`:
 * primero se consulta si ya existe la cabecera de esa finca/semana/año (de
 * CUALQUIER usuario — el unique de `planes_semana` incluye `user_id`, así
 * que un upsert directo con el usuario actual duplicaría la fila si otro
 * admin ya la había creado), y solo se inserta la que falte.
 */
async function guardarResumenSemanal(
  supabase: SupabaseClient,
  resumen: ResumenSemanalImportado,
  userId: string,
  onProgreso?: (mensaje: string) => void,
): Promise<void> {
  onProgreso?.(`Guardando el consolidado en el Plan general (semana ${resumen.semana}/${resumen.anio})...`)
  const fincas = [...new Set(resumen.filas.map((f) => f.finca))]

  const { data: existentes, error: errorExistentes } = await supabase
    .from('planes_semana')
    .select('id, finca')
    .eq('anio', resumen.anio)
    .eq('semana', resumen.semana)
    .in('finca', fincas)
  if (errorExistentes) throw new Error(`planes_semana: ${errorExistentes.message}`)
  const planIdDe = new Map((existentes ?? []).map((p) => [p.finca, p.id]))

  const faltantes = fincas
    .filter((finca) => !planIdDe.has(finca))
    .map((finca) => ({ finca, anio: resumen.anio, semana: resumen.semana, user_id: userId }))
  if (faltantes.length > 0) {
    const { data: nuevos, error: errorNuevos } = await supabase.from('planes_semana').insert(faltantes).select('id, finca')
    if (errorNuevos) throw new Error(`planes_semana: ${errorNuevos.message}`)
    for (const nuevo of nuevos ?? []) planIdDe.set(nuevo.finca, nuevo.id)
  }

  const itemsUpsert: { plan_id: string; referencia: string; pallets_plan: number; cajas_plan: number; cajas_20kg_plan: number }[] = []
  for (const f of resumen.filas) {
    const planId = planIdDe.get(f.finca)
    if (!planId) continue
    itemsUpsert.push({
      plan_id: planId,
      referencia: f.referencia,
      pallets_plan: f.pallets,
      cajas_plan: f.cajas,
      cajas_20kg_plan: f.cajas20kg,
    })
  }
  onProgreso?.(`Guardando ${itemsUpsert.length} línea(s) de Plan general...`)
  for (const lote of enLotes(itemsUpsert, 500)) {
    const { error } = await supabase.from('plan_items').upsert(lote, { onConflict: 'plan_id,referencia' })
    if (error) throw new Error(`plan_items: ${error.message}`)
  }
}
