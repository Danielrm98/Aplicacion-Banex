import { useRef, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import {
  leerLibroExcelRegistro,
  procesarLibroRegistroHistorico,
  guardarImportacionRegistroHistorico,
  calcularCajasExcelPorFincaSemana,
  calcularCajas20kgExcelPorMarca,
  calcularItemsExcelPorFincaFechaMarca,
  type ResultadoImportacionRegistro,
  type ItemExcelPorClave,
} from '../lib/importarRegistroHistoricoExcel'
import type { Referencia } from '../types/produccion'
import SectionHeading from './SectionHeading'

// Pestaña "Importar histórico": sube el Excel maestro de siempre ("BD
// Racimos Diario" + "BD Producción Diaria") y rellena producciones/
// produccion_items de todo lo que la app no tenga capturado aún — nunca
// toca una finca+fecha que ya tenga un registro guardado (por eso primero
// trae TODAS las existentes, paginando, antes de procesar el archivo).
interface FincaFechaExistentes {
  claves: Set<string>
  // Si `producciones` llegó a tener dos filas para la misma finca+fecha (la
  // tabla no tiene una restricción única que lo impida — ver confirmarImportacion
  // más abajo sobre reintentos duplicados), aquí quedan para poder avisar en
  // vez de dejarlo pasar en silencio.
  duplicados: { finca: string; fecha: string; cantidad: number }[]
}

async function traerFincaFechaExistentes(): Promise<FincaFechaExistentes> {
  const conteo = new Map<string, number>()
  const tamanoPagina = 1000
  let desde = 0
  for (;;) {
    // Sin .order() la paginación con .range() no tiene un orden garantizado
    // entre páginas — con la tabla ya pasando de 1000 filas, eso dejó una vez
    // 18 finca+fecha que SÍ existían fuera de este Set, y la importación los
    // insertó de nuevo pensando que eran días nuevos. 'id' como desempate
    // estable evita que se repita.
    const { data, error } = await supabase
      .from('producciones')
      .select('finca, fecha')
      .order('id')
      .range(desde, desde + tamanoPagina - 1)
    if (error) throw new Error(`No se pudo leer lo ya registrado: ${error.message}`)
    for (const fila of data ?? []) {
      const clave = `${fila.finca}|${fila.fecha}`
      conteo.set(clave, (conteo.get(clave) ?? 0) + 1)
    }
    if (!data || data.length < tamanoPagina) break
    desde += tamanoPagina
  }

  const duplicados: { finca: string; fecha: string; cantidad: number }[] = []
  for (const [clave, cantidad] of conteo) {
    if (cantidad > 1) {
      const [finca, fecha] = clave.split('|')
      duplicados.push({ finca, fecha, cantidad })
    }
  }
  return { claves: new Set(conteo.keys()), duplicados }
}

interface FilaDuplicado {
  id: string
  created_at: string
  fecha: string
  user_id: string
  area_recorrida: number | null
  hora_finalizacion: string | null
  notas: string | null
  grado_semana_7: number | null
  grado_semana_8: number | null
  grado_semana_9: number | null
  grado_semana_10: number | null
  grado_semana_11: number | null
  grado_semana_12: number | null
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
}

interface DetalleDuplicado {
  finca: string
  fecha: string
  filas: FilaDuplicado[]
}

// NOTA IMPORTANTE (dejado a propósito tras un error real): esta pestaña
// llegó a tener un botón que borraba automáticamente una de las dos copias
// cuando una finca+fecha tenía más de un registro, asumiendo que siempre
// era un duplicado accidental de la importación. Resultó falso: FLORIDA y
// LAS GOLONDRINAS registran normalmente MÁS DE UN camión/viaje el mismo día
// como registros separados (con horas, racimos y notas de camión distintas
// cada uno) — son datos reales, no errores. El botón de borrado automático
// causó la pérdida de al menos un registro real antes de detectarse esto, y
// se quitó. Esta función solo LEE y muestra el detalle crudo para que un
// humano decida — nunca debe volver a borrar nada por su cuenta.
async function traerDetalleDuplicados(duplicados: { finca: string; fecha: string }[]): Promise<DetalleDuplicado[]> {
  const detalle: DetalleDuplicado[] = []
  for (const { finca, fecha } of duplicados) {
    const { data, error } = await supabase
      .from('producciones')
      .select(
        'id, created_at, fecha, user_id, area_recorrida, hora_finalizacion, notas, grado_semana_7, grado_semana_8, grado_semana_9, grado_semana_10, grado_semana_11, grado_semana_12, racimos_semana_7, racimos_semana_8, racimos_semana_9, racimos_semana_10, racimos_semana_11, racimos_semana_12, racimos_recusados, canastillas, fruta_no_vendida, promedio_manos',
      )
      .eq('finca', finca)
      .eq('fecha', fecha)
      .order('created_at')
    if (error) throw new Error(`No se pudo leer ${finca} ${fecha}: ${error.message}`)
    detalle.push({ finca, fecha, filas: (data ?? []) as FilaDuplicado[] })
  }
  return detalle
}

interface ComparacionCajas {
  finca: string
  semana: number
  cajasExcel: number
  cajasApp: number
  diferencia: number
}

interface ComparacionMarca {
  marca: string
  cajasExcel: number
  cajasApp: number
  diferencia: number
}

// Trae, por finca+semana, el total de cantidad_cajas ya guardado en
// produccion_items (sumando todas las líneas de todos los registros de esa
// finca+semana, sea cual sea el origen: importación histórica o capturado a
// mano) — solo lectura, para comparar contra lo que de verdad dice el Excel
// y encontrar en qué finca+semana está la diferencia.
async function traerCajasAppPorFincaSemana(): Promise<Map<string, number>> {
  const mapa = new Map<string, number>()
  const tamanoPagina = 1000
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('producciones')
      .select('finca, semana, items:produccion_items(cantidad_cajas)')
      .order('id')
      .range(desde, desde + tamanoPagina - 1)
    if (error) throw new Error(`No se pudo leer producciones: ${error.message}`)
    for (const fila of data ?? []) {
      const clave = `${fila.finca}|${fila.semana}`
      const cajasFila = (fila.items ?? []).reduce((s, it) => s + it.cantidad_cajas, 0)
      mapa.set(clave, (mapa.get(clave) ?? 0) + cajasFila)
    }
    if (!data || data.length < tamanoPagina) break
    desde += tamanoPagina
  }
  return mapa
}

// Trae, por marca (referencia), el total de cajas_20kg ya guardado en
// produccion_items — solo lectura, para comparar contra el Excel y
// encontrar en qué marca está cualquier diferencia de cajas 20kg.
async function traerCajas20kgAppPorMarca(): Promise<Map<string, number>> {
  const mapa = new Map<string, number>()
  const tamanoPagina = 1000
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('produccion_items')
      .select('referencia, cajas_20kg')
      .order('id')
      .range(desde, desde + tamanoPagina - 1)
    if (error) throw new Error(`No se pudo leer produccion_items: ${error.message}`)
    for (const fila of data ?? []) {
      mapa.set(fila.referencia, (mapa.get(fila.referencia) ?? 0) + fila.cajas_20kg)
    }
    if (!data || data.length < tamanoPagina) break
    desde += tamanoPagina
  }
  return mapa
}

interface ItemAppPorClave {
  cantidadCajas: number
  cajas20kg: number
  itemIds: { id: string; cantidadCajas: number; cajas20kg: number }[]
}

// Como `traerCajas20kgAppPorMarca`, pero agrupado por finca+fecha+marca —
// el detalle que deja encontrar línea por línea dónde está una diferencia,
// y además trae los id de produccion_items para poder corregir cajas_20kg
// cuando corresponda.
async function traerItemsAppPorFincaFechaMarca(): Promise<Map<string, ItemAppPorClave>> {
  const mapa = new Map<string, ItemAppPorClave>()
  const tamanoPagina = 1000
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('producciones')
      .select('finca, fecha, items:produccion_items(id, referencia, cantidad_cajas, cajas_20kg)')
      .order('id')
      .range(desde, desde + tamanoPagina - 1)
    if (error) throw new Error(`No se pudo leer producciones: ${error.message}`)
    for (const fila of data ?? []) {
      for (const item of fila.items ?? []) {
        const clave = `${fila.finca}|${fila.fecha}|${item.referencia}`
        const existente = mapa.get(clave) ?? { cantidadCajas: 0, cajas20kg: 0, itemIds: [] }
        existente.cantidadCajas += item.cantidad_cajas
        existente.cajas20kg += item.cajas_20kg
        existente.itemIds.push({ id: item.id, cantidadCajas: item.cantidad_cajas, cajas20kg: item.cajas_20kg })
        mapa.set(clave, existente)
      }
    }
    if (!data || data.length < tamanoPagina) break
    desde += tamanoPagina
  }
  return mapa
}

interface DiferenciaItem {
  finca: string
  fecha: string
  marca: string
  cantidadCajasExcel: number
  cantidadCajasApp: number
  cajas20kgExcel: number
  cajas20kgApp: number
  itemIds: { id: string; cantidadCajas: number; cajas20kg: number }[]
}

// El Excel maestro usa los nombres viejos para GOLONDRINA NUEVA/VIEJA y LAS
// DELICIAS hasta donde él mismo los deja de usar, pero en la app el campo ya
// venía registrando esos mismos días bajo el nombre unificado (LAS
// GOLONDRINAS / FLORIDA) desde antes de lo que asumía el corte de semana 42
// de ProductionForm.tsx. Como la importación compara nombres de finca tal
// cual, no reconoció esos días como "ya existentes" y hay buena evidencia
// (ver comparación Excel vs app por finca+semana) de que insertó una copia
// extra bajo el nombre viejo, duplicando producción real. Esto lo verifica
// cruzando, para cada fila con nombre viejo, si existe una fila con el
// nombre unificado en la MISMA fecha exacta — solo lectura.
const FINCAS_UNIFICADAS_IMPORT: Record<string, string> = {
  'GOLONDRINA NUEVA': 'LAS GOLONDRINAS',
  'GOLONDRINA VIEJA': 'LAS GOLONDRINAS',
  'LAS DELICIAS': 'FLORIDA',
}

interface GrupoAliasComparado {
  fincaVieja: string
  fincaNueva: string
  fecha: string
  cajasVieja: number
  cajasNueva: number
  idsVieja: string[]
}

// Compara por DÍA, no fila por fila: algunos días tienen más de un registro
// por finca (varios camiones), así que lo correcto es sumar TODO lo viejo de
// ese día (GOLONDRINA NUEVA + GOLONDRINA VIEJA cuentan juntas, ambas van a
// LAS GOLONDRINAS) contra TODO lo que ya hay guardado ese mismo día bajo el
// nombre unificado. Solo se considera "duplicado seguro de borrar" cuando
// ambos totales coinciden exacto — si no coinciden, puede que el Excel y la
// app no tengan exactamente la misma información ese día (p. ej. un camión
// que falta por capturar), y borrar ahí sí perdería datos reales.
async function traerComparacionAlias(): Promise<GrupoAliasComparado[]> {
  const nombresViejos = Object.keys(FINCAS_UNIFICADAS_IMPORT)
  const { data, error } = await supabase
    .from('producciones')
    .select('id, finca, fecha, items:produccion_items(cantidad_cajas)')
    .in('finca', nombresViejos)
  if (error) throw new Error(`No se pudo leer producciones: ${error.message}`)
  const viejas = (data ?? []) as { id: string; finca: string; fecha: string; items: { cantidad_cajas: number }[] }[]

  const grupos = new Map<string, { fincaNueva: string; fecha: string; cajas: number; ids: string[]; nombresViejos: Set<string> }>()
  for (const v of viejas) {
    const fincaNueva = FINCAS_UNIFICADAS_IMPORT[v.finca]
    const clave = `${fincaNueva}|${v.fecha}`
    const cajas = (v.items ?? []).reduce((s, it) => s + it.cantidad_cajas, 0)
    const g = grupos.get(clave) ?? { fincaNueva, fecha: v.fecha, cajas: 0, ids: [], nombresViejos: new Set<string>() }
    g.cajas += cajas
    g.ids.push(v.id)
    g.nombresViejos.add(v.finca)
    grupos.set(clave, g)
  }

  const resultados: GrupoAliasComparado[] = []
  for (const g of grupos.values()) {
    const { data: nuevas, error: errorNueva } = await supabase
      .from('producciones')
      .select('items:produccion_items(cantidad_cajas)')
      .eq('finca', g.fincaNueva)
      .eq('fecha', g.fecha)
    if (errorNueva) throw new Error(`No se pudo leer ${g.fincaNueva} ${g.fecha}: ${errorNueva.message}`)
    const cajasNueva = ((nuevas ?? []) as { items: { cantidad_cajas: number }[] }[]).reduce(
      (s, fila) => s + (fila.items ?? []).reduce((s2, it) => s2 + it.cantidad_cajas, 0),
      0,
    )
    resultados.push({
      fincaVieja: [...g.nombresViejos].join(' + '),
      fincaNueva: g.fincaNueva,
      fecha: g.fecha,
      cajasVieja: g.cajas,
      cajasNueva,
      idsVieja: g.ids,
    })
  }
  return resultados.sort((a, b) => a.fecha.localeCompare(b.fecha))
}

// Unifica las dos marcas casi-idénticas del catálogo ("CHIQUITAORGPP" y
// "CHIQUITA ORGPP", la segunda con un espacio de más) en una sola —
// reasigna toda fila que use la vieja hacia la que queda, y borra la vieja
// del catálogo. Caso puntual, no un merge genérico de cualquier par de
// marcas.
const MARCA_VIEJA_CHIQUITA = 'CHIQUITA ORGPP'
const MARCA_NUEVA_CHIQUITA = 'CHIQUITAORGPP'

interface PreviaUnificacionMarca {
  produccionItems: number
  planItems: number
  planDiaItems: number
  tieneEspecificacion: boolean
}

async function traerPreviaUnificacionMarca(): Promise<PreviaUnificacionMarca> {
  const [produccionItems, planItems, planDiaItems, especificacion] = await Promise.all([
    supabase.from('produccion_items').select('id', { count: 'exact', head: true }).eq('referencia', MARCA_VIEJA_CHIQUITA),
    supabase.from('plan_items').select('id', { count: 'exact', head: true }).eq('referencia', MARCA_VIEJA_CHIQUITA),
    supabase.from('plan_dia_items').select('id', { count: 'exact', head: true }).eq('referencia', MARCA_VIEJA_CHIQUITA),
    supabase.from('especificaciones_marcas').select('marca').eq('marca', MARCA_VIEJA_CHIQUITA).maybeSingle(),
  ])
  if (produccionItems.error) throw new Error(`No se pudo leer produccion_items: ${produccionItems.error.message}`)
  if (planItems.error) throw new Error(`No se pudo leer plan_items: ${planItems.error.message}`)
  if (planDiaItems.error) throw new Error(`No se pudo leer plan_dia_items: ${planDiaItems.error.message}`)
  if (especificacion.error) throw new Error(`No se pudo leer especificaciones_marcas: ${especificacion.error.message}`)
  return {
    produccionItems: produccionItems.count ?? 0,
    planItems: planItems.count ?? 0,
    planDiaItems: planDiaItems.count ?? 0,
    tieneEspecificacion: especificacion.data !== null,
  }
}

async function unificarMarcaChiquita(onProgreso: (mensaje: string) => void): Promise<void> {
  const { error: errorItems } = await supabase
    .from('produccion_items')
    .update({ referencia: MARCA_NUEVA_CHIQUITA })
    .eq('referencia', MARCA_VIEJA_CHIQUITA)
  if (errorItems) throw new Error(`No se pudo reasignar produccion_items: ${errorItems.message}`)
  onProgreso('Reasignadas las líneas de produccion_items.')

  const { error: errorPlanItems } = await supabase
    .from('plan_items')
    .update({ referencia: MARCA_NUEVA_CHIQUITA })
    .eq('referencia', MARCA_VIEJA_CHIQUITA)
  if (errorPlanItems) {
    throw new Error(
      `No se pudo reasignar plan_items (puede que algún plan ya tenga las dos marcas juntas, lo que viola la restricción única): ${errorPlanItems.message}`,
    )
  }
  onProgreso('Reasignadas las líneas de plan_items.')

  const { error: errorPlanDiaItems } = await supabase
    .from('plan_dia_items')
    .update({ referencia: MARCA_NUEVA_CHIQUITA })
    .eq('referencia', MARCA_VIEJA_CHIQUITA)
  if (errorPlanDiaItems) {
    throw new Error(
      `No se pudo reasignar plan_dia_items (puede que algún plan ya tenga las dos marcas juntas, lo que viola la restricción única): ${errorPlanDiaItems.message}`,
    )
  }
  onProgreso('Reasignadas las líneas de plan_dia_items.')

  const { data: especificacionNueva, error: errorLeerEspecNueva } = await supabase
    .from('especificaciones_marcas')
    .select('marca')
    .eq('marca', MARCA_NUEVA_CHIQUITA)
    .maybeSingle()
  if (errorLeerEspecNueva) throw new Error(`No se pudo leer especificaciones_marcas: ${errorLeerEspecNueva.message}`)
  if (especificacionNueva === null) {
    const { error: errorReasignarEspec } = await supabase
      .from('especificaciones_marcas')
      .update({ marca: MARCA_NUEVA_CHIQUITA })
      .eq('marca', MARCA_VIEJA_CHIQUITA)
    if (errorReasignarEspec) throw new Error(`No se pudo reasignar especificaciones_marcas: ${errorReasignarEspec.message}`)
  } else {
    const { error: errorBorrarEspec } = await supabase
      .from('especificaciones_marcas')
      .delete()
      .eq('marca', MARCA_VIEJA_CHIQUITA)
    if (errorBorrarEspec) throw new Error(`No se pudo borrar la especificación vieja: ${errorBorrarEspec.message}`)
  }
  onProgreso('Especificación de marca (PDF) resuelta.')

  const { error: errorBorrarReferencia } = await supabase.from('referencias').delete().eq('marca', MARCA_VIEJA_CHIQUITA)
  if (errorBorrarReferencia) throw new Error(`No se pudo borrar "${MARCA_VIEJA_CHIQUITA}" del catálogo: ${errorBorrarReferencia.message}`)
  onProgreso(`Listo: "${MARCA_VIEJA_CHIQUITA}" se unificó en "${MARCA_NUEVA_CHIQUITA}" y se borró del catálogo.`)
}

export default function ImportarRegistroHistoricoTab({
  fincasValidas,
  referenciasValidas,
}: {
  fincasValidas: string[]
  referenciasValidas: Referencia[]
}) {
  const { session } = useAuth()
  const [arrastrando, setArrastrando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacionRegistro | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [progreso, setProgreso] = useState<string[]>([])
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [duplicados, setDuplicados] = useState<{ finca: string; fecha: string; cantidad: number }[]>([])
  const [detalleDuplicados, setDetalleDuplicados] = useState<DetalleDuplicado[]>([])
  const [cargandoDetalle, setCargandoDetalle] = useState(false)
  const [comparacion, setComparacion] = useState<ComparacionCajas[] | null>(null)
  const [comparando, setComparando] = useState(false)
  const [comparacionMarca, setComparacionMarca] = useState<ComparacionMarca[] | null>(null)
  const [comparandoMarca, setComparandoMarca] = useState(false)
  const [comparacionAlias, setComparacionAlias] = useState<GrupoAliasComparado[] | null>(null)
  const [verificandoAlias, setVerificandoAlias] = useState(false)
  const [borrandoAlias, setBorrandoAlias] = useState(false)
  const [progresoAlias, setProgresoAlias] = useState<string[]>([])
  const [previaMarca, setPreviaMarca] = useState<PreviaUnificacionMarca | null>(null)
  const [verificandoMarca, setVerificandoMarca] = useState(false)
  const [unificandoMarca, setUnificandoMarca] = useState(false)
  const [progresoMarca, setProgresoMarca] = useState<string[]>([])
  const [diferenciasItem, setDiferenciasItem] = useState<DiferenciaItem[] | null>(null)
  const [comparandoItem, setComparandoItem] = useState(false)
  const [corrigiendoItem, setCorrigiendoItem] = useState(false)
  const [progresoCorreccion, setProgresoCorreccion] = useState<string[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const autoCorregibles = diferenciasItem?.filter((d) => d.cantidadCajasExcel === d.cantidadCajasApp && d.itemIds.length === 1) ?? []
  const requierenRevision = diferenciasItem?.filter((d) => !(d.cantidadCajasExcel === d.cantidadCajasApp && d.itemIds.length === 1)) ?? []

  async function corregirCajas20kg() {
    if (autoCorregibles.length === 0) return
    if (
      !confirm(
        `¿Corregir cajas_20kg (y peso_neto_kg) de ${autoCorregibles.length} línea(s) para que coincidan exacto con el Excel? Son casos donde la cantidad de cajas ya coincide y hay una sola línea en la app — solo se ajusta el peso/cajas 20kg, nunca la cantidad de cajas. No se puede deshacer.`,
      )
    )
      return
    setCorrigiendoItem(true)
    setProgresoCorreccion([])
    setError(null)
    try {
      for (const d of autoCorregibles) {
        const item = d.itemIds[0]
        const pesoNetoKg = item.cantidadCajas > 0 ? d.cajas20kgExcel / item.cantidadCajas : 0
        const { error: errorUpdate } = await supabase
          .from('produccion_items')
          .update({ cajas_20kg: d.cajas20kgExcel, peso_neto_kg: pesoNetoKg })
          .eq('id', item.id)
        if (errorUpdate) throw new Error(`No se pudo corregir ${d.finca} ${d.fecha} ${d.marca}: ${errorUpdate.message}`)
        setProgresoCorreccion((prev) => [
          ...prev,
          `${d.finca} — ${d.fecha} — ${d.marca}: ${d.cajas20kgApp.toLocaleString('es', { maximumFractionDigits: 2 })} → ${d.cajas20kgExcel.toLocaleString('es', { maximumFractionDigits: 2 })} cajas 20kg.`,
        ])
      }
      setDiferenciasItem(requierenRevision)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron corregir las cajas 20kg.')
    } finally {
      setCorrigiendoItem(false)
    }
  }

  async function verificarMarca() {
    setVerificandoMarca(true)
    setError(null)
    try {
      setPreviaMarca(await traerPreviaUnificacionMarca())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo verificar la marca.')
    } finally {
      setVerificandoMarca(false)
    }
  }

  async function unificarMarca() {
    if (!previaMarca) return
    if (
      !confirm(
        `¿Unificar "${MARCA_VIEJA_CHIQUITA}" en "${MARCA_NUEVA_CHIQUITA}"? Se reasignan ${previaMarca.produccionItems} línea(s) de producción, ${previaMarca.planItems} de plan semanal y ${previaMarca.planDiaItems} de plan diario, y se borra "${MARCA_VIEJA_CHIQUITA}" del catálogo. No se puede deshacer.`,
      )
    )
      return
    setUnificandoMarca(true)
    setProgresoMarca([])
    setError(null)
    try {
      await unificarMarcaChiquita((mensaje) => setProgresoMarca((prev) => [...prev, mensaje]))
      setPreviaMarca(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo unificar la marca.')
    } finally {
      setUnificandoMarca(false)
    }
  }

  async function verificarAlias() {
    setVerificandoAlias(true)
    setError(null)
    setProgresoAlias([])
    try {
      const resultadoAlias = await traerComparacionAlias()
      setComparacionAlias(resultadoAlias)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo verificar los alias de finca unificada.')
    } finally {
      setVerificandoAlias(false)
    }
  }

  async function borrarAlias() {
    if (!comparacionAlias) return
    const coinciden = comparacionAlias.filter((d) => d.cajasVieja === d.cajasNueva)
    if (coinciden.length === 0) return
    const totalCajas = coinciden.reduce((s, d) => s + d.cajasVieja, 0)
    const totalIds = coinciden.reduce((s, d) => s + d.idsVieja.length, 0)
    if (
      !confirm(
        `¿Borrar ${totalIds} registro(s) guardados bajo el nombre viejo (GOLONDRINA NUEVA/VIEJA/LAS DELICIAS), con ${totalCajas.toLocaleString('es')} cajas en total? Cada día tiene el mismo total exacto de cajas ya guardado bajo el nombre unificado (LAS GOLONDRINAS/FLORIDA), que se deja intacto. No se puede deshacer.`,
      )
    )
      return
    setBorrandoAlias(true)
    setProgresoAlias([])
    setError(null)
    try {
      for (const d of coinciden) {
        for (const id of d.idsVieja) {
          const { error: errorBorrar } = await supabase.from('producciones').delete().eq('id', id)
          if (errorBorrar) throw new Error(`No se pudo borrar ${d.fincaVieja} ${d.fecha}: ${errorBorrar.message}`)
        }
        setProgresoAlias((prev) => [
          ...prev,
          `Borrado ${d.fincaVieja} — ${d.fecha} (${d.cajasVieja.toLocaleString('es')} cajas), se dejó ${d.fincaNueva} intacto.`,
        ])
      }
      setComparacionAlias(comparacionAlias.filter((d) => d.cajasVieja !== d.cajasNueva))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron borrar los registros con nombre viejo.')
    } finally {
      setBorrandoAlias(false)
    }
  }

  async function procesarArchivo(file: File) {
    setError(null)
    setResultado(null)
    setGuardadoOk(false)
    setProgreso([])
    setDuplicados([])
    setDetalleDuplicados([])
    setComparacion(null)
    setComparacionMarca(null)
    setDiferenciasItem(null)
    setProgresoCorreccion([])
    setNombreArchivo(file.name)

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError(
        'Ese archivo no es .xlsx (puede ser .xlsb, el formato binario de Excel). Ábrelo en Excel y usa Archivo → Guardar como → "Libro de Excel (*.xlsx)", y sube ese archivo.',
      )
      return
    }

    setProcesando(true)
    try {
      const [workbook, fincaFechaExistentes] = await Promise.all([leerLibroExcelRegistro(file), traerFincaFechaExistentes()])
      setDuplicados(fincaFechaExistentes.duplicados)
      if (fincaFechaExistentes.duplicados.length > 0) {
        setCargandoDetalle(true)
        traerDetalleDuplicados(fincaFechaExistentes.duplicados)
          .then(setDetalleDuplicados)
          .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo leer el detalle de los duplicados.'))
          .finally(() => setCargandoDetalle(false))
      }
      const procesado = procesarLibroRegistroHistorico(workbook, fincasValidas, referenciasValidas, fincaFechaExistentes.claves)
      setResultado(procesado)

      // Comparación de solo lectura: cajas del Excel vs cajas ya guardadas en
      // la app, por finca+semana, para localizar exactamente dónde está
      // cualquier diferencia (no escribe nada en Supabase).
      setComparando(true)
      Promise.all([
        Promise.resolve(calcularCajasExcelPorFincaSemana(workbook, fincasValidas, fincaFechaExistentes.claves)),
        traerCajasAppPorFincaSemana(),
      ])
        .then(([cajasExcel, cajasApp]) => {
          const claves = new Set<string>()
          const excelMap = new Map<string, number>()
          for (const c of cajasExcel) {
            const clave = `${c.finca}|${c.semana}`
            excelMap.set(clave, c.cajas)
            claves.add(clave)
          }
          for (const clave of cajasApp.keys()) claves.add(clave)

          const filas: ComparacionCajas[] = [...claves].map((clave) => {
            const [finca, semanaTexto] = clave.split('|')
            const cajasExcelVal = excelMap.get(clave) ?? 0
            const cajasAppVal = cajasApp.get(clave) ?? 0
            return { finca, semana: Number(semanaTexto), cajasExcel: cajasExcelVal, cajasApp: cajasAppVal, diferencia: cajasAppVal - cajasExcelVal }
          })
          const conDiferencia = filas
            .filter((f) => f.diferencia !== 0)
            .sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia))
          setComparacion(conDiferencia)
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo comparar cajas Excel vs app.'))
        .finally(() => setComparando(false))

      // Misma idea, pero de cajas 20kg por marca: para encontrar en qué
      // referencia está cualquier diferencia de cajas 20kg (solo lectura).
      setComparandoMarca(true)
      Promise.all([
        Promise.resolve(calcularCajas20kgExcelPorMarca(workbook, referenciasValidas)),
        traerCajas20kgAppPorMarca(),
      ])
        .then(([{ porMarca, sinMatch }, cajasApp]) => {
          const marcas = new Set<string>()
          const excelMap = new Map<string, number>()
          for (const m of porMarca) {
            excelMap.set(m.marca, m.cajas20kg)
            marcas.add(m.marca)
          }
          for (const marca of cajasApp.keys()) marcas.add(marca)

          const filas: ComparacionMarca[] = [...marcas].map((marca) => {
            const cajasExcelVal = excelMap.get(marca) ?? 0
            const cajasAppVal = cajasApp.get(marca) ?? 0
            return { marca, cajasExcel: cajasExcelVal, cajasApp: cajasAppVal, diferencia: cajasAppVal - cajasExcelVal }
          })
          for (const s of sinMatch) {
            filas.push({ marca: `${s.texto} (sin match en catálogo)`, cajasExcel: s.cajas20kg, cajasApp: 0, diferencia: -s.cajas20kg })
          }
          const conDiferencia = filas
            .filter((f) => Math.abs(f.diferencia) > 0.01)
            .sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia))
          setComparacionMarca(conDiferencia)
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo comparar cajas 20kg Excel vs app.'))
        .finally(() => setComparandoMarca(false))

      // Mismo detalle, pero por finca+fecha+marca (línea por línea), para
      // poder corregir cajas_20kg puntuales en vez de solo diagnosticar por
      // marca (solo lectura hasta que se confirme la corrección).
      setComparandoItem(true)
      Promise.all([
        Promise.resolve(
          calcularItemsExcelPorFincaFechaMarca(workbook, fincasValidas, referenciasValidas, fincaFechaExistentes.claves),
        ),
        traerItemsAppPorFincaFechaMarca(),
      ])
        .then(([itemsExcel, itemsApp]) => {
          const claves = new Set<string>()
          const excelMap = new Map<string, ItemExcelPorClave>()
          for (const it of itemsExcel) {
            const clave = `${it.finca}|${it.fecha}|${it.marca}`
            excelMap.set(clave, it)
            claves.add(clave)
          }
          for (const clave of itemsApp.keys()) claves.add(clave)

          const diferencias: DiferenciaItem[] = []
          for (const clave of claves) {
            const excel = excelMap.get(clave)
            const app = itemsApp.get(clave)
            const cajas20kgExcel = excel?.cajas20kg ?? 0
            const cajas20kgApp = app?.cajas20kg ?? 0
            if (Math.abs(cajas20kgExcel - cajas20kgApp) <= 0.01) continue
            const [finca, fecha, marca] = clave.split('|')
            diferencias.push({
              finca,
              fecha,
              marca,
              cantidadCajasExcel: excel?.cantidadCajas ?? 0,
              cantidadCajasApp: app?.cantidadCajas ?? 0,
              cajas20kgExcel,
              cajas20kgApp,
              itemIds: app?.itemIds ?? [],
            })
          }
          diferencias.sort((a, b) => Math.abs(b.cajas20kgExcel - b.cajas20kgApp) - Math.abs(a.cajas20kgExcel - a.cajas20kgApp))
          setDiferenciasItem(diferencias)
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo comparar cajas 20kg línea por línea.'))
        .finally(() => setComparandoItem(false))
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo leer el archivo. ¿Seguro que tiene las hojas "BD Racimos Diario" y "BD Producción Diaria"?',
      )
    } finally {
      setProcesando(false)
    }
  }

  async function confirmarImportacion() {
    const userId = session?.user.id
    if (!resultado || !userId) return
    setError(null)
    setGuardando(true)
    try {
      await guardarImportacionRegistroHistorico(supabase, resultado, userId, (mensaje) => setProgreso((prev) => [...prev, mensaje]))
      setGuardadoOk(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la importación.')
      // Se limpia el resultado a propósito: si se guardó una parte antes del
      // error, reintentar con esta misma vista previa (ya desactualizada)
      // volvería a insertar esos días otra vez (producciones no tiene una
      // restricción única por finca+fecha). Hay que volver a soltar el
      // archivo para que se revise de nuevo qué ya quedó guardado.
      setResultado(null)
    } finally {
      setGuardando(false)
    }
  }

  function limpiar() {
    setResultado(null)
    setNombreArchivo(null)
    setError(null)
    setProgreso([])
    setGuardadoOk(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const totalDias = resultado?.gruposNuevos.length ?? 0
  const totalItems = resultado?.gruposNuevos.reduce((s, g) => s + g.items.length, 0) ?? 0

  return (
    <div>
      <p className="mb-4 text-sm text-gray-500">
        Arrastra aquí el Excel maestro de producción diaria (formato <strong>.xlsx</strong>, hojas "BD Racimos Diario" y
        "BD Producción Diaria") para rellenar el histórico que a la app todavía le falte: racimos cosechados por edad,
        racimos recusados, canastillas, fruta no vendida, promedio de manos, y las cajas producidas por marca. Nunca
        toca una finca y fecha que ya tenga un registro guardado — puedes subir el mismo archivo las veces que
        quieras, nunca duplica. El transporte (placa, sello, contenedor, horas) no viene en este Excel con ese nivel
        de detalle, así que esta importación no lo incluye.
      </p>

      <div className="mb-4 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>Verificar duplicados por unificación de fincas</SectionHeading>
        <p className="mb-3 text-sm text-gray-600">
          GOLONDRINA NUEVA, GOLONDRINA VIEJA y LAS DELICIAS se unificaron en LAS GOLONDRINAS/FLORIDA. El Excel y la
          app no cambiaron esos nombres al mismo tiempo, así que la importación pudo no reconocer un día ya
          capturado bajo el nombre nuevo y guardarlo de nuevo bajo el nombre viejo. Esto compara, por día, el total
          de cajas con nombre viejo contra el total ya guardado ese mismo día con el nombre unificado (solo lectura).
        </p>
        <button
          onClick={verificarAlias}
          disabled={verificandoAlias}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          {verificandoAlias ? 'Verificando...' : 'Verificar'}
        </button>

        {comparacionAlias && comparacionAlias.length === 0 && (
          <p className="mt-3 text-xs text-green-700">No se encontró ninguna coincidencia.</p>
        )}

        {comparacionAlias && comparacionAlias.length > 0 && (
          <>
            {comparacionAlias.some((d) => d.cajasVieja === d.cajasNueva) && (
              <div className="mt-3">
                <p className="text-xs font-medium text-gray-700">
                  Coinciden exacto (seguro borrar la copia con nombre viejo):
                </p>
                <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-100">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                        <th className="px-3 py-2 font-medium">Fecha</th>
                        <th className="px-2 py-2 font-medium">Nombre viejo</th>
                        <th className="px-2 py-2 text-right font-medium">Cajas</th>
                        <th className="px-2 py-2 font-medium">Nombre unificado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparacionAlias
                        .filter((d) => d.cajasVieja === d.cajasNueva)
                        .map((d) => (
                          <tr key={`${d.fincaNueva}|${d.fecha}`} className="border-b border-gray-100">
                            <td className="px-3 py-1.5 text-gray-900">{d.fecha}</td>
                            <td className="px-2 py-1.5 text-gray-700">{d.fincaVieja}</td>
                            <td className="px-2 py-1.5 text-right text-gray-700">{d.cajasVieja.toLocaleString('es')}</td>
                            <td className="px-2 py-1.5 text-gray-700">{d.fincaNueva}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <button
                  onClick={borrarAlias}
                  disabled={borrandoAlias}
                  className="mt-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-50"
                >
                  {borrandoAlias ? 'Borrando...' : 'Borrar las copias con nombre viejo que coinciden exacto'}
                </button>
                <p className="mt-1 text-xs text-gray-500">
                  Borra solo la(s) fila(s) con el nombre viejo; la fila con el nombre unificado (la que queda viva en
                  Historial) nunca se toca.
                </p>
              </div>
            )}

            {comparacionAlias.some((d) => d.cajasVieja !== d.cajasNueva) && (
              <div className="mt-3">
                <p className="text-xs font-medium text-amber-800">
                  NO coinciden — revisar a mano en Historial antes de tocar nada (borrar aquí podría perder cajas
                  reales que no estén capturadas en ningún otro lado):
                </p>
                <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-amber-200">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-amber-200 bg-amber-50 text-left text-amber-700">
                        <th className="px-3 py-2 font-medium">Fecha</th>
                        <th className="px-2 py-2 font-medium">Nombre viejo</th>
                        <th className="px-2 py-2 text-right font-medium">Cajas (viejo)</th>
                        <th className="px-2 py-2 font-medium">Nombre unificado</th>
                        <th className="px-2 py-2 text-right font-medium">Cajas (unificado)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparacionAlias
                        .filter((d) => d.cajasVieja !== d.cajasNueva)
                        .map((d) => (
                          <tr key={`${d.fincaNueva}|${d.fecha}`} className="border-b border-amber-100">
                            <td className="px-3 py-1.5 text-amber-900">{d.fecha}</td>
                            <td className="px-2 py-1.5 text-amber-800">{d.fincaVieja}</td>
                            <td className="px-2 py-1.5 text-right text-amber-800">{d.cajasVieja.toLocaleString('es')}</td>
                            <td className="px-2 py-1.5 text-amber-800">{d.fincaNueva}</td>
                            <td className="px-2 py-1.5 text-right text-amber-800">{d.cajasNueva.toLocaleString('es')}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {progresoAlias.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-gray-600">
                {progresoAlias.map((linea, i) => (
                  <li key={i}>{linea}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="mb-4 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>
          Unificar marca "{MARCA_VIEJA_CHIQUITA}" en "{MARCA_NUEVA_CHIQUITA}"
        </SectionHeading>
        <p className="mb-3 text-sm text-gray-600">
          El catálogo tiene dos marcas casi idénticas (una con espacio de más). Esto reasigna toda línea que use "
          {MARCA_VIEJA_CHIQUITA}" hacia "{MARCA_NUEVA_CHIQUITA}" y borra la vieja del catálogo.
        </p>
        <button
          onClick={verificarMarca}
          disabled={verificandoMarca}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          {verificandoMarca ? 'Verificando...' : 'Verificar'}
        </button>
        {previaMarca && (
          <div className="mt-3 text-sm text-gray-700">
            <p>
              {previaMarca.produccionItems.toLocaleString('es')} línea(s) de producción, {previaMarca.planItems.toLocaleString('es')}{' '}
              de plan semanal y {previaMarca.planDiaItems.toLocaleString('es')} de plan diario usan "{MARCA_VIEJA_CHIQUITA}".
              {previaMarca.tieneEspecificacion && ' También tiene una especificación (PDF) propia.'}
            </p>
            <button
              onClick={unificarMarca}
              disabled={unificandoMarca}
              className="mt-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              {unificandoMarca ? 'Unificando...' : 'Unificar'}
            </button>
            {progresoMarca.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-gray-600">
                {progresoMarca.map((linea, i) => (
                  <li key={i}>{linea}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {!resultado && (
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setArrastrando(true)
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(e) => {
            e.preventDefault()
            setArrastrando(false)
            const file = e.dataTransfer.files?.[0]
            if (file) procesarArchivo(file)
          }}
          onClick={() => inputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
            arrastrando ? 'border-banex-500 bg-banex-50' : 'border-gray-300 bg-white hover:border-banex-300 hover:bg-banex-50/40'
          }`}
        >
          <span className="mb-2 text-3xl">📥</span>
          <p className="text-sm font-medium text-gray-700">
            {procesando ? 'Leyendo archivo...' : 'Arrastra el archivo .xlsx aquí, o haz clic para elegirlo'}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) procesarArchivo(file)
            }}
          />
        </div>
      )}

      {error && <p className="mt-3 whitespace-pre-line text-sm text-red-600">{error}</p>}

      {duplicados.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-800">
            Hay {duplicados.length.toLocaleString('es')} finca+fecha con más de un registro guardado en la app. Esto
            puede ser normal (p. ej. dos camiones/viajes el mismo día registrados por separado, cada uno con sus
            propias notas y horas) o un error real — esta pestaña ya NO borra nada automáticamente, solo muestra el
            detalle crudo para que lo revises tú mismo en Historial antes de decidir:
          </p>
          <div className="mt-2 max-h-80 space-y-3 overflow-y-auto">
            {cargandoDetalle && <p className="text-xs text-amber-700">Cargando detalle...</p>}
            {detalleDuplicados.map((d) => (
              <div key={`${d.finca}|${d.fecha}`} className="text-xs text-amber-800">
                <p className="font-medium">
                  {d.finca} — {d.fecha} ({d.filas.length} registros)
                </p>
                <ul className="ml-3 space-y-0.5 font-mono text-[11px] text-amber-700">
                  {d.filas.map((fila) => (
                    <li key={fila.id}>
                      id:{fila.id.slice(0, 8)} creado:{fila.created_at} user:{fila.user_id.slice(0, 8)} area:
                      {String(fila.area_recorrida)} hora:{String(fila.hora_finalizacion)} notas:{String(fila.notas)}{' '}
                      grados:[{fila.grado_semana_7},{fila.grado_semana_8},{fila.grado_semana_9},{fila.grado_semana_10}
                      ,{fila.grado_semana_11},{fila.grado_semana_12}] racimos:[{fila.racimos_semana_7},
                      {fila.racimos_semana_8},{fila.racimos_semana_9},{fila.racimos_semana_10},
                      {fila.racimos_semana_11},{fila.racimos_semana_12}] recusados:{fila.racimos_recusados}{' '}
                      canastillas:{fila.canastillas} fruta:{fila.fruta_no_vendida} manos:{String(fila.promedio_manos)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {(comparando || (comparacion && comparacion.length > 0)) && (
        <div className="mt-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Comparación de cajas — Excel vs app, por finca y semana</SectionHeading>
          <p className="mb-2 text-sm text-gray-600">
            Solo lectura, no cambia nada. Suma "Cajas Procesadas" de todo "BD Producción Diaria" por finca+semana
            (ISO) y lo compara contra lo que ya está guardado en produccion_items para esa misma finca+semana. Solo se
            listan las filas donde NO coinciden, ordenadas de mayor a menor diferencia.
          </p>
          {comparando && <p className="text-xs text-gray-500">Comparando...</p>}
          {comparacion && comparacion.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                    <th className="px-3 py-2 font-medium">Finca</th>
                    <th className="px-2 py-2 text-right font-medium">Semana</th>
                    <th className="px-2 py-2 text-right font-medium">Cajas Excel</th>
                    <th className="px-2 py-2 text-right font-medium">Cajas app</th>
                    <th className="px-2 py-2 text-right font-medium">Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {comparacion.map((c) => (
                    <tr key={`${c.finca}|${c.semana}`} className="border-b border-gray-100">
                      <td className="px-3 py-1.5 font-medium text-gray-900">{c.finca}</td>
                      <td className="px-2 py-1.5 text-right text-gray-700">{c.semana}</td>
                      <td className="px-2 py-1.5 text-right text-gray-700">{c.cajasExcel.toLocaleString('es')}</td>
                      <td className="px-2 py-1.5 text-right text-gray-700">{c.cajasApp.toLocaleString('es')}</td>
                      <td
                        className={`px-2 py-1.5 text-right font-medium ${c.diferencia > 0 ? 'text-red-600' : 'text-amber-600'}`}
                      >
                        {c.diferencia > 0 ? '+' : ''}
                        {c.diferencia.toLocaleString('es')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {comparacion && comparacion.length === 0 && !comparando && (
        <p className="mt-3 text-xs text-green-700">
          Comparación de cajas Excel vs app por finca+semana: todo coincide exactamente.
        </p>
      )}

      {(comparandoMarca || (comparacionMarca && comparacionMarca.length > 0)) && (
        <div className="mt-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Comparación de cajas 20kg — Excel vs app, por marca</SectionHeading>
          <p className="mb-2 text-sm text-gray-600">
            Solo lectura, no cambia nada. Suma "Cajas 20kg Reales" de todo "BD Producción Diaria" por marca
            (referencia, normalizada contra el catálogo igual que hace la importación) y lo compara contra lo ya
            guardado en produccion_items para esa misma marca. Solo se listan las marcas donde NO coinciden,
            ordenadas de mayor a menor diferencia.
          </p>
          {comparandoMarca && <p className="text-xs text-gray-500">Comparando...</p>}
          {comparacionMarca && comparacionMarca.length > 0 && (
            <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-100">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                    <th className="px-3 py-2 font-medium">Marca</th>
                    <th className="px-2 py-2 text-right font-medium">Cajas 20kg Excel</th>
                    <th className="px-2 py-2 text-right font-medium">Cajas 20kg app</th>
                    <th className="px-2 py-2 text-right font-medium">Diferencia</th>
                  </tr>
                </thead>
                <tbody>
                  {comparacionMarca.map((c) => (
                    <tr key={c.marca} className="border-b border-gray-100">
                      <td className="px-3 py-1.5 font-medium text-gray-900">{c.marca}</td>
                      <td className="px-2 py-1.5 text-right text-gray-700">
                        {c.cajasExcel.toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-2 py-1.5 text-right text-gray-700">
                        {c.cajasApp.toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right font-medium ${c.diferencia > 0 ? 'text-red-600' : 'text-amber-600'}`}
                      >
                        {c.diferencia > 0 ? '+' : ''}
                        {c.diferencia.toLocaleString('es', { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {comparacionMarca && comparacionMarca.length === 0 && !comparandoMarca && (
        <p className="mt-3 text-xs text-green-700">
          Comparación de cajas 20kg Excel vs app por marca: todo coincide exactamente.
        </p>
      )}

      {(comparandoItem || (diferenciasItem && diferenciasItem.length > 0)) && (
        <div className="mt-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Diferencias de cajas 20kg — línea por línea (finca+fecha+marca)</SectionHeading>
          <p className="mb-2 text-sm text-gray-600">
            Compara, por finca+fecha+marca, el Excel contra lo guardado en produccion_items. Cuando la cantidad de
            cajas ya coincide y hay una sola línea en la app, se puede corregir automáticamente cajas_20kg (y
            peso_neto_kg) para que coincida exacto con el Excel — la cantidad de cajas nunca se toca. El resto queda
            para revisar a mano.
          </p>
          {comparandoItem && <p className="text-xs text-gray-500">Comparando...</p>}

          {autoCorregibles.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-medium text-gray-700">Se puede corregir automático ({autoCorregibles.length}):</p>
              <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-gray-100">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                      <th className="px-3 py-2 font-medium">Finca</th>
                      <th className="px-2 py-2 font-medium">Fecha</th>
                      <th className="px-2 py-2 font-medium">Marca</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas 20kg Excel</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas 20kg app</th>
                    </tr>
                  </thead>
                  <tbody>
                    {autoCorregibles.map((d) => (
                      <tr key={`${d.finca}|${d.fecha}|${d.marca}`} className="border-b border-gray-100">
                        <td className="px-3 py-1.5 text-gray-900">{d.finca}</td>
                        <td className="px-2 py-1.5 text-gray-700">{d.fecha}</td>
                        <td className="px-2 py-1.5 text-gray-700">{d.marca}</td>
                        <td className="px-2 py-1.5 text-right text-gray-700">
                          {d.cajas20kgExcel.toLocaleString('es', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-2 py-1.5 text-right text-gray-700">
                          {d.cajas20kgApp.toLocaleString('es', { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                onClick={corregirCajas20kg}
                disabled={corrigiendoItem}
                className="mt-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 disabled:opacity-50"
              >
                {corrigiendoItem ? 'Corrigiendo...' : `Corregir estas ${autoCorregibles.length} línea(s)`}
              </button>
              {progresoCorreccion.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-gray-600">
                  {progresoCorreccion.map((linea, i) => (
                    <li key={i}>{linea}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {requierenRevision.length > 0 && (
            <div>
              <p className="text-xs font-medium text-amber-800">
                Revisar a mano en Historial ({requierenRevision.length}) — la cantidad de cajas no coincide o hay más
                de una línea ese día, así que no se puede corregir automático con certeza:
              </p>
              <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-amber-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-amber-200 bg-amber-50 text-left text-amber-700">
                      <th className="px-3 py-2 font-medium">Finca</th>
                      <th className="px-2 py-2 font-medium">Fecha</th>
                      <th className="px-2 py-2 font-medium">Marca</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas Excel</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas app</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas 20kg Excel</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas 20kg app</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requierenRevision.map((d) => (
                      <tr key={`${d.finca}|${d.fecha}|${d.marca}`} className="border-b border-amber-100">
                        <td className="px-3 py-1.5 text-amber-900">{d.finca}</td>
                        <td className="px-2 py-1.5 text-amber-800">{d.fecha}</td>
                        <td className="px-2 py-1.5 text-amber-800">{d.marca}</td>
                        <td className="px-2 py-1.5 text-right text-amber-800">{d.cantidadCajasExcel.toLocaleString('es')}</td>
                        <td className="px-2 py-1.5 text-right text-amber-800">{d.cantidadCajasApp.toLocaleString('es')}</td>
                        <td className="px-2 py-1.5 text-right text-amber-800">
                          {d.cajas20kgExcel.toLocaleString('es', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-2 py-1.5 text-right text-amber-800">
                          {d.cajas20kgApp.toLocaleString('es', { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {diferenciasItem && diferenciasItem.length === 0 && !comparandoItem && (
        <p className="mt-3 text-xs text-green-700">
          Diferencias de cajas 20kg línea por línea: todo coincide exactamente.
        </p>
      )}

      {resultado && !guardadoOk && (
        <div className="mt-4 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <SectionHeading>Vista previa — {nombreArchivo}</SectionHeading>
          <p className="mb-3 text-sm text-gray-600">
            {totalDias.toLocaleString('es')} día(s) nuevo(s) por registrar, con {totalItems.toLocaleString('es')} línea(s)
            de cajas ({resultado.totalCajasNuevas.toLocaleString('es')} cajas en total), en {resultado.porFinca.length}{' '}
            finca(s). {resultado.diasOmitidosPorExistente.toLocaleString('es')} día(s) del Excel ya tenían un registro
            guardado y se dejaron intactos. Revisa que los números cuadren antes de confirmar.
          </p>
          <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-100">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                  <th className="px-3 py-2 font-medium">Finca</th>
                  <th className="px-2 py-2 text-right font-medium">Días nuevos</th>
                  <th className="px-2 py-2 text-right font-medium">Líneas de cajas</th>
                  <th className="px-2 py-2 text-right font-medium">Cajas</th>
                </tr>
              </thead>
              <tbody>
                {resultado.porFinca.map((f) => (
                  <tr key={f.finca} className="border-b border-gray-100">
                    <td className="px-3 py-1.5 font-medium text-gray-900">{f.finca}</td>
                    <td className="px-2 py-1.5 text-right text-gray-700">{f.dias.toLocaleString('es')}</td>
                    <td className="px-2 py-1.5 text-right text-gray-700">{f.items.toLocaleString('es')}</td>
                    <td className="px-2 py-1.5 text-right text-gray-700">{f.cajas.toLocaleString('es')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {resultado.fincasOmitidas.length > 0 && (
            <p className="mt-3 text-xs text-amber-700">
              Fincas del Excel que no coinciden con ninguna del catálogo: {resultado.fincasOmitidas.join(', ')}
            </p>
          )}
          {resultado.referenciasOmitidas.length > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              Referencias del Excel que no coinciden con ninguna del catálogo (
              {resultado.cajasReferenciasOmitidas.toLocaleString('es')} cajas sin importar por esto):{' '}
              {resultado.referenciasOmitidas.join(', ')}
            </p>
          )}
          {resultado.diasNoReconocidos > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              {resultado.diasNoReconocidos.toLocaleString('es')} fila(s) con un nombre de día que no se reconoció, se
              omitieron.
            </p>
          )}
          {resultado.itemsDeDiaExistente > 0 && (
            <p className="mt-2 text-xs text-gray-500">
              {resultado.itemsDeDiaExistente.toLocaleString('es')} línea(s) de cajas son de días que ya tienen un
              registro guardado en la app — no se pierden, siguen ahí, solo no se tocan de nuevo.
            </p>
          )}
          {resultado.itemsSinEncabezado > 0 && (
            <p className="mt-2 text-xs text-amber-700">
              {resultado.itemsSinEncabezado.toLocaleString('es')} línea(s) de cajas ({resultado.cajasSinEncabezado.toLocaleString('es')}{' '}
              cajas) no tienen un día correspondiente en "BD Racimos Diario" — revisa si ese día quedó sin fila en esa
              hoja.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              onClick={confirmarImportacion}
              disabled={guardando || totalDias === 0}
              className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : totalDias === 0 ? 'Nada nuevo por importar' : 'Confirmar e importar'}
            </button>
            <button
              onClick={limpiar}
              disabled={guardando}
              className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              Cancelar
            </button>
          </div>
          {progreso.length > 0 && (
            <ul className="mt-3 space-y-0.5 text-xs text-gray-500">
              {progreso.map((linea, i) => (
                <li key={i}>{linea}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {guardadoOk && (
        <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-medium text-green-800">
            ✅ Importación guardada. Ve a la pestaña "Historial" para verla.
          </p>
          <button
            onClick={limpiar}
            className="mt-3 rounded-lg border border-green-300 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
          >
            Importar otro archivo
          </button>
        </div>
      )}
    </div>
  )
}
