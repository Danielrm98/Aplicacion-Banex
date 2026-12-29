import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { usePerfil } from '../lib/usePerfil'
import { useFincas } from '../lib/useFincas'
import { useColaSincronizacion } from '../lib/useColaSincronizacion'
import { itemsVisibles, useRegresar } from '../components/Layout'
import { getIsoWeek, getIsoYear, semanasEnAnioIso } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { posicionFinca } from '../lib/ordenFincas'
import { BANEX_LOGO_URL } from '../lib/logo'
import { useResumenGeneral, sumarRangoSemanas, type RacimosPorEdad } from '../lib/useResumenGeneral'
import { usePresupuestoSemana } from '../lib/usePresupuestoSemana'
import { usePlanCajas20kgPorSemana, sumarRangoPlanCajas20kg } from '../lib/usePlanCajas20kgPorSemana'
import { useRechazosSemana, sumarRangoRechazos } from '../lib/useRechazosSemana'

const SEMANAS_DISPONIBLES = Array.from({ length: 53 }, (_, i) => i + 1)

const FORMATO_ENTERO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })
const FORMATO_UN_DECIMAL = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const FORMATO_PORCENTAJE = new Intl.NumberFormat('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const EDADES_RACIMOS = [7, 8, 9, 10, 11, 12] as const
const COLOR_POR_EDAD: Record<number, string> = {
  7: 'bg-banex-200',
  8: 'bg-banex-300',
  9: 'bg-banex-400',
  10: 'bg-banex-500',
  11: 'bg-banex-600',
  12: 'bg-banex-800',
}

function TarjetaKpi({
  titulo,
  valor,
  detalle,
  nota,
  badge,
  children,
}: {
  titulo: string
  valor: string | null
  detalle?: string
  nota?: string
  badge?: { texto: string; tono: 'bien' | 'atencion' }
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">{titulo}</p>
      {valor !== null ? (
        <>
          <p className="mt-1 text-2xl font-bold text-banex-900">{valor}</p>
          {detalle && <p className="mt-0.5 text-xs text-gray-500">{detalle}</p>}
          {badge && (
            <span
              className={`mt-2 inline-block w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                badge.tono === 'bien' ? 'bg-banex-100 text-banex-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {badge.texto}
            </span>
          )}
        </>
      ) : (
        <>
          <p className="mt-1 text-2xl font-bold text-gray-300">Sin datos</p>
          {nota && <p className="mt-0.5 text-xs text-gray-400">{nota}</p>}
        </>
      )}
      {children}
    </div>
  )
}

function DistribucionEdadRacimos({ porEdad, total }: { porEdad: RacimosPorEdad; total: number }) {
  if (total <= 0) return null
  return (
    <div className="mt-3">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
        {EDADES_RACIMOS.map((edad) => {
          const porcentaje = (porEdad[edad] / total) * 100
          if (porcentaje <= 0) return null
          return <div key={edad} className={COLOR_POR_EDAD[edad]} style={{ width: `${porcentaje}%` }} title={`${edad} semanas: ${porcentaje.toFixed(1)}%`} />
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {EDADES_RACIMOS.map((edad) => (
          <span key={edad} className="flex items-center gap-1 text-[11px] text-gray-500">
            <span className={`h-2 w-2 shrink-0 rounded-full ${COLOR_POR_EDAD[edad]}`} />
            {edad} sem {((porEdad[edad] / total) * 100).toFixed(0)}%
          </span>
        ))}
      </div>
    </div>
  )
}

function saludoFormal(): string {
  const hora = new Date().getHours()
  if (hora < 12) return 'Buenos días'
  if (hora < 18) return 'Buenas tardes'
  return 'Buenas noches'
}

const ROL_LABEL: Record<string, string> = {
  admin: 'Administrador',
  admin_lectura: 'Administrador (solo lectura)',
  operador: 'Operador',
}

// Una línea corta por acceso, solo para los menús más usados — el resto se
// ve bien con únicamente ícono + nombre, no hace falta explicar todos.
const DESCRIPCIONES: Record<string, string> = {
  '/registrar': 'Captura diaria de racimos, cajas y canastillas por finca.',
  '/registros': 'Historial completo de lo ya registrado, por finca y fecha.',
  '/reportes': 'Indicadores de producción, cumplimiento y calidad.',
  '/plan': 'Plan de corte por finca para la semana.',
  '/plan-general': 'Consolidado del plan de corte de todas las fincas.',
  '/ranking-marcas': 'Cumplimiento de cajas por marca frente al plan.',
  '/catalogo': 'Fincas, marcas, usuarios y demás datos maestros.',
  '/novedades': 'Alertas de datos fuera de lo normal por finca, semana a semana.',
  '/flete-falso': 'Pallets producidos vs. cupos de transporte, por finca y día.',
  '/planos': 'Mapas y KMZ de cada finca, para descargar y abrir en Google Earth.',
  '/evaluaciones': 'Calificación de labores por lote, con ubicación y seguimiento de pendientes.',
}

// Agrupa los accesos rápidos en carpetas temáticas, para que la landing no
// sea una sola lista larga de 20 menús. El orden de `rutas` dentro de cada
// grupo es el orden en que se muestran las tarjetas al abrir la carpeta.
const GRUPOS: { id: string; titulo: string; icono: string; rutas: string[] }[] = [
  {
    id: 'produccion',
    titulo: 'Producción',
    icono: '🌾',
    rutas: ['/registrar', '/evaluaciones', '/plan', '/plan-general', '/venta-canastillas'],
  },
  { id: 'inventario', titulo: 'Inventario de fruta', icono: '📦', rutas: ['/registro-embolse', '/control-barcadilla', '/registro-repique'] },
  { id: 'logistica', titulo: 'Logística y Transporte', icono: '🚚', rutas: ['/transporte', '/flete-falso'] },
  {
    id: 'generales',
    titulo: 'Generales',
    icono: '🗒️',
    rutas: ['/embolses', '/repiques', '/recobro', '/reportes', '/ranking-marcas', '/registro-lluvia', '/novedades', '/planos'],
  },
  { id: 'modificaciones', titulo: 'Modificaciones', icono: '🛠️', rutas: ['/escalera-produccion', '/registros', '/especificaciones', '/catalogo'] },
  { id: 'empacadora', titulo: 'Empacadora', icono: '🏭', rutas: ['/perfil-racimo', '/evaluacion-banda'] },
]

export default function HomePage() {
  const { perfil } = usePerfil()
  const { fincas } = useFincas()
  const { pendientes } = useColaSincronizacion()
  const { resumen } = useResumenGeneral()
  const { filas: presupuesto } = usePresupuestoSemana()
  const { resumen: planSemanal } = usePlanCajas20kgPorSemana()
  const { filas: rechazos } = useRechazosSemana()
  const navigate = useNavigate()
  const regresar = useRegresar()
  // La carpeta abierta de "Accesos rápidos" vive en la URL (?carpeta=...) en
  // vez de en un useState: así queda en el historial del navegador, y el
  // botón "Regresar" de una pantalla interna (p. ej. Registrar) puede volver
  // a la carpeta desde la que se entró en vez de saltar directo al listado
  // de carpetas.
  const [searchParams] = useSearchParams()
  const grupoAbiertoId = searchParams.get('carpeta')

  const accesos = itemsVisibles(perfil?.rol).filter((item) => item.to !== '/')
  const grupos = GRUPOS.map((grupo) => ({
    ...grupo,
    items: grupo.rutas.map((ruta) => accesos.find((item) => item.to === ruta)).filter((item): item is (typeof accesos)[number] => !!item),
  })).filter((grupo) => grupo.items.length > 0)
  const grupoAbierto = grupos.find((grupo) => grupo.id === grupoAbiertoId) ?? null

  const fecha = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const anio = getIsoYear(fechaLocalHoy())
  const semana = getIsoWeek(fechaLocalHoy())
  const nombre = perfil?.nombre ?? perfil?.usuario ?? ''

  // Filtro "comparar semana X a semana Y" del Resumen general — por defecto
  // es el año a la fecha (semana 1 a la actual), pero el usuario puede
  // acotarlo para comparar cualquier rango de semanas entre sí.
  const [semanaDesde, setSemanaDesde] = useState(1)
  const [semanaHasta, setSemanaHasta] = useState(semana)
  const esRangoPorDefecto = semanaDesde === 1 && semanaHasta === semana

  // Filtro de finca del Resumen general: null = todas las fincas juntas (el
  // consolidado de siempre). Con una finca elegida, todas las tarjetas se
  // acotan a esa finca sola.
  const [fincaFiltro, setFincaFiltro] = useState<string | null>(null)
  const fincasOrdenadas = [...fincas].sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre))

  const rango = resumen ? sumarRangoSemanas(resumen.porSemana, anio, semanaDesde, semanaHasta, fincaFiltro) : null

  const claveFincaPresupuesto = fincaFiltro ?? 'TOTAL'
  const presupuestoFinca = presupuesto.filter((f) => f.finca === claveFincaPresupuesto)
  // El presupuesto por finca se importa de hojas puntuales del mismo Excel
  // (ver importarPresupuestoExcel.ts); una finca "histórica" que ya se
  // unificó en otra (p. ej. GOLONDRINA NUEVA/VIEJA, LAS DELICIAS) no tiene
  // hoja propia — se avisa en vez de mostrar un cumplimiento inventado.
  const fincaSinPresupuestoPropio = fincaFiltro !== null && presupuestoFinca.length === 0
  const notaSinPresupuestoFinca = `El presupuesto no está desglosado para ${fincaFiltro} (se unificó en otra finca o no viene en el Excel importado).`

  const presupuestoRango = presupuestoFinca.filter((f) => f.anio === anio && f.semana >= semanaDesde && f.semana <= semanaHasta)
  const racimosPresupuestados = presupuestoRango.reduce((suma, f) => suma + (f.racimos_presupuestados ?? 0), 0)
  const cajasPresupuestadas = presupuestoRango.reduce((suma, f) => suma + (f.cajas_20kg_presupuestadas ?? 0), 0)
  const cumplimientoEmbolse = rango && racimosPresupuestados > 0 ? (rango.racimosTotal / racimosPresupuestados) * 100 : null
  const cumplimientoCajas20kg = rango && cajasPresupuestadas > 0 ? (rango.cajas20kg / cajasPresupuestadas) * 100 : null

  // "A cierre de año" (cajas y cajas/ha): no comparan lo real contra el
  // presupuesto directamente (eso ya lo hace "Cumplimiento cajas 20kg"),
  // sino que proyectan lo real del rango elegido a las 52/53 semanas del
  // año — el mismo ritmo semanal que ya se tiene (cajas reales ÷ semanas
  // con dato) se extiende a las semanas que faltan por cerrar, y esa
  // proyección (en cajas, y también en cajas/ha dividiendo entre las
  // hectáreas reales) se compara contra el presupuesto del año completo.
  // Así, entre más avanza el año, la proyección se acerca más a lo real
  // (con 1 semana de dato se proyecta todo el año a ese ritmo; con 50 de
  // 53, solo se extrapolan las 3 que faltan).
  const presupuestoAnioCompleto = presupuestoFinca.filter((f) => f.anio === anio)
  const cajasPresupuestadasAnioCompleto = presupuestoAnioCompleto.reduce((suma, f) => suma + (f.cajas_20kg_presupuestadas ?? 0), 0)
  const cajasHaPresupuestadasAnioCompleto = presupuestoAnioCompleto.reduce((suma, f) => suma + (f.cajas_ha_presupuestadas ?? 0), 0)
  const hectareasReales = fincaFiltro
    ? (fincas.find((f) => f.nombre === fincaFiltro)?.hectareas ?? 0)
    : fincas.reduce((suma, f) => suma + (f.hectareas ?? 0), 0)

  const semanasEnAnio = semanasEnAnioIso(anio)
  const semanasConDato = Math.max(semanaHasta - semanaDesde + 1, 1)
  const cajasProyectadasAnio = rango ? (rango.cajas20kg / semanasConDato) * semanasEnAnio : null
  const cumplimientoCierreAnioCajas =
    cajasProyectadasAnio !== null && cajasPresupuestadasAnioCompleto > 0 ? (cajasProyectadasAnio / cajasPresupuestadasAnioCompleto) * 100 : null
  const cajasHaReal = rango && hectareasReales > 0 ? rango.cajas20kg / hectareasReales : null
  const cajasHaProyectada = cajasProyectadasAnio !== null && hectareasReales > 0 ? cajasProyectadasAnio / hectareasReales : null
  const cumplimientoCierreAnioCajasHa =
    cajasHaProyectada !== null && cajasHaPresupuestadasAnioCompleto > 0 ? (cajasHaProyectada / cajasHaPresupuestadasAnioCompleto) * 100 : null

  // "Cumplimiento plan semanal": lo producido (cajas de 20kg) contra lo
  // programado en el Plan general — a diferencia de las tarjetas de arriba,
  // el Plan general sí tiene datos por finca desde siempre (no depende de
  // ningún Excel de presupuesto). Usa su propio filtro de semana (una semana
  // puntual o todas), independiente del rango "comparar semanas" de las
  // demás tarjetas: comparar un rango amplio de semanas contra el plan
  // semanal da un % que no significa nada (mezcla metas de semanas
  // distintas), así que esta tarjeta necesita poder verse semana a semana.
  const [semanaPlanFiltro, setSemanaPlanFiltro] = useState<number | null>(semana)
  const planDesde = semanaPlanFiltro ?? 1
  const planHasta = semanaPlanFiltro ?? 53
  const rangoPlanProducido = resumen ? sumarRangoSemanas(resumen.porSemana, anio, planDesde, planHasta, fincaFiltro) : null
  const rangoPlanMeta = planSemanal ? sumarRangoPlanCajas20kg(planSemanal.porSemana, anio, planDesde, planHasta, fincaFiltro) : null
  const cumplimientoPlanSemanal =
    rangoPlanProducido && rangoPlanMeta && rangoPlanMeta.cajas20kgPlan > 0
      ? (rangoPlanProducido.cajas20kg / rangoPlanMeta.cajas20kgPlan) * 100
      : null

  // Rechazo por calidad y por manejo, importado a Catálogo → Rechazos desde
  // la hoja "BD Producción Diaria" (columnas "Cajas Rechazadas"/"Cajas
  // Manejo"). Mientras no se haya importado ningún archivo, `rechazos`
  // queda vacío y las tarjetas de rechazo muestran "Sin datos" en vez de un
  // 0 que podría confundirse con "no hubo rechazo esta semana".
  const hayDatosRechazo = rechazos.length > 0
  const rechazoRango = sumarRangoRechazos(rechazos, anio, semanaDesde, semanaHasta, fincaFiltro)

  // "Cajas exportadas" = lo producido menos ese rechazo. El de calidad y el
  // de manejo ya vienen en caja a caja (como "Cajas Procesadas"); el de
  // cajas 20kg se calcula aparte en la importación (Cajas 20kg Reales menos
  // Cajas 20kg Exportadas), porque el factor de conversión es por marca.
  const cajasExportadasCajaACaja = rango
    ? rango.cajasCajaACaja - rechazoRango.cajasRechazadasCalidad - rechazoRango.cajasRechazadasManejo
    : null
  const cajasExportadas20kg = rango ? rango.cajas20kg - rechazoRango.cajas20kgRechazadas : null

  return (
    <div>
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-banex-700 via-banex-700 to-banex-900 p-6 text-white shadow-md sm:p-8">
        <div className="flex items-center gap-3">
          <img src={BANEX_LOGO_URL} alt="BANEX S.A." className="h-11 w-11 shrink-0 rounded-md bg-white object-contain p-1" />
          <div className="text-xs font-semibold tracking-wide text-banex-100 uppercase">BANEX S.A. · Sistema de gestión agrícola</div>
        </div>
        <h1 className="mt-4 text-2xl font-bold sm:text-3xl">
          {saludoFormal()}
          {nombre ? `, ${nombre}` : ''}
        </h1>
        <p className="mt-1 text-sm text-banex-100 capitalize">{fecha}</p>

        <div className="mt-5 flex flex-wrap gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Semana {semana}</span>
          {perfil?.rol && <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{ROL_LABEL[perfil.rol]}</span>}
          <select
            value={fincaFiltro ?? ''}
            onChange={(e) => setFincaFiltro(e.target.value || null)}
            className="rounded-full border-none bg-white/15 px-3 py-1 text-xs font-semibold text-white focus:outline-none [&>option]:text-gray-900"
            title="Filtrar las tarjetas de abajo por finca"
          >
            <option value="">
              {fincas.length} finca{fincas.length === 1 ? '' : 's'} (todas)
            </option>
            {fincasOrdenadas.map((f) => (
              <option key={f.nombre} value={f.nombre}>
                {f.nombre}
              </option>
            ))}
          </select>
          {pendientes > 0 ? (
            <span className="rounded-full bg-amber-400/90 px-3 py-1 text-xs font-semibold text-banex-900">
              📶 {pendientes} pendiente{pendientes === 1 ? '' : 's'} de sincronizar
            </span>
          ) : (
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">✓ Todo sincronizado</span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold w-fit">
          <span className="text-banex-100">Comparar semanas</span>
          <select
            value={semanaDesde}
            onChange={(e) => {
              const v = Number(e.target.value)
              setSemanaDesde(v)
              if (v > semanaHasta) setSemanaHasta(v)
            }}
            className="rounded-md border border-white/30 bg-white/10 px-1.5 py-0.5 text-white focus:outline-none [&>option]:text-gray-900"
          >
            {SEMANAS_DISPONIBLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <span className="text-banex-100">a</span>
          <select
            value={semanaHasta}
            onChange={(e) => {
              const v = Number(e.target.value)
              setSemanaHasta(v)
              if (v < semanaDesde) setSemanaDesde(v)
            }}
            className="rounded-md border border-white/30 bg-white/10 px-1.5 py-0.5 text-white focus:outline-none [&>option]:text-gray-900"
          >
            {SEMANAS_DISPONIBLES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {!esRangoPorDefecto && (
            <button
              type="button"
              onClick={() => {
                setSemanaDesde(1)
                setSemanaHasta(semana)
              }}
              className="text-banex-100 underline decoration-dotted underline-offset-2 hover:text-white"
            >
              Restablecer
            </button>
          )}
        </div>
      </div>

      <div className="mt-8">
        <h2 className="text-lg font-bold text-banex-900">Resumen general</h2>
        <p className="text-sm text-gray-500">
          Indicadores de semanas {semanaDesde} a {semanaHasta} · {fincaFiltro ?? 'todas las fincas'}. Los que aún no tienen fuente de datos se
          irán conectando más adelante.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TarjetaKpi
            titulo="Cumplimiento cajas 20kg"
            valor={cumplimientoCajas20kg !== null ? `${FORMATO_PORCENTAJE.format(cumplimientoCajas20kg)}%` : null}
            detalle={
              cumplimientoCajas20kg !== null && rango
                ? `${FORMATO_ENTERO.format(rango.cajas20kg)} de ${FORMATO_ENTERO.format(cajasPresupuestadas)} cajas ppto.`
                : undefined
            }
            nota={fincaSinPresupuestoPropio ? notaSinPresupuestoFinca : 'Falta importar el presupuesto de cajas (Catálogo → Presupuesto).'}
            badge={cumplimientoCajas20kg !== null ? { texto: cumplimientoCajas20kg >= 100 ? 'En meta' : 'Atención', tono: cumplimientoCajas20kg >= 100 ? 'bien' : 'atencion' } : undefined}
          />
          <TarjetaKpi
            titulo="Cumplimiento a cierre de año (cajas)"
            valor={cumplimientoCierreAnioCajas !== null ? `${FORMATO_PORCENTAJE.format(cumplimientoCierreAnioCajas)}%` : null}
            detalle={
              cumplimientoCierreAnioCajas !== null && rango && cajasProyectadasAnio !== null
                ? `${FORMATO_ENTERO.format(cajasProyectadasAnio)} proyectadas de ${FORMATO_ENTERO.format(cajasPresupuestadasAnioCompleto)} cajas ppto. (real: ${FORMATO_ENTERO.format(rango.cajas20kg)} a la semana ${semanaHasta})`
                : undefined
            }
            nota={fincaSinPresupuestoPropio ? notaSinPresupuestoFinca : 'Falta importar el presupuesto de cajas (Catálogo → Presupuesto).'}
            badge={
              cumplimientoCierreAnioCajas !== null
                ? { texto: cumplimientoCierreAnioCajas >= 100 ? 'En meta' : 'Atención', tono: cumplimientoCierreAnioCajas >= 100 ? 'bien' : 'atencion' }
                : undefined
            }
          />
          <TarjetaKpi
            titulo="Cumplimiento a cierre de año (cajas/ha)"
            valor={cumplimientoCierreAnioCajasHa !== null ? `${FORMATO_PORCENTAJE.format(cumplimientoCierreAnioCajasHa)}%` : null}
            detalle={
              cumplimientoCierreAnioCajasHa !== null && cajasHaProyectada !== null && cajasHaReal !== null
                ? `${FORMATO_UN_DECIMAL.format(cajasHaProyectada)} proyectadas de ${FORMATO_UN_DECIMAL.format(cajasHaPresupuestadasAnioCompleto)} cajas/ha ppto. (real: ${FORMATO_UN_DECIMAL.format(cajasHaReal)} a la semana ${semanaHasta})`
                : undefined
            }
            nota={fincaSinPresupuestoPropio ? notaSinPresupuestoFinca : 'Falta importar el presupuesto de cajas/ha (Catálogo → Presupuesto).'}
            badge={
              cumplimientoCierreAnioCajasHa !== null
                ? { texto: cumplimientoCierreAnioCajasHa >= 100 ? 'En meta' : 'Atención', tono: cumplimientoCierreAnioCajasHa >= 100 ? 'bien' : 'atencion' }
                : undefined
            }
          />
          <TarjetaKpi
            titulo="Cumplimiento embolse"
            valor={cumplimientoEmbolse !== null ? `${FORMATO_PORCENTAJE.format(cumplimientoEmbolse)}%` : null}
            detalle={
              cumplimientoEmbolse !== null && rango
                ? `${FORMATO_ENTERO.format(rango.racimosTotal)} de ${FORMATO_ENTERO.format(racimosPresupuestados)} racimos ppto.`
                : undefined
            }
            nota={fincaSinPresupuestoPropio ? notaSinPresupuestoFinca : 'Falta importar el presupuesto de racimos (Catálogo → Presupuesto).'}
            badge={cumplimientoEmbolse !== null ? { texto: cumplimientoEmbolse >= 100 ? 'En meta' : 'Atención', tono: cumplimientoEmbolse >= 100 ? 'bien' : 'atencion' } : undefined}
          />
          <TarjetaKpi
            titulo="Racimos cosechados"
            valor={rango ? FORMATO_ENTERO.format(rango.racimosTotal) : null}
            detalle={rango ? `Acumulado, semanas ${semanaDesde}-${semanaHasta}` : undefined}
          >
            {rango && <DistribucionEdadRacimos porEdad={rango.racimosPorEdad} total={rango.racimosTotal} />}
          </TarjetaKpi>
          <TarjetaKpi
            titulo="Rechazo por calidad"
            valor={hayDatosRechazo ? `${FORMATO_ENTERO.format(rechazoRango.cajasRechazadasCalidad)} cajas` : null}
            detalle={
              hayDatosRechazo
                ? `${FORMATO_ENTERO.format(rechazoRango.cajas20kgRechazadasCalidad)} cajas de 20kg · semanas ${semanaDesde}-${semanaHasta} · ${fincaFiltro ?? 'todas las fincas'}`
                : undefined
            }
            nota="Falta importar el rechazo (Catálogo → Rechazos)."
          />
          <TarjetaKpi
            titulo="Rechazo por manejo"
            valor={hayDatosRechazo ? `${FORMATO_ENTERO.format(rechazoRango.cajasRechazadasManejo)} cajas` : null}
            detalle={
              hayDatosRechazo
                ? `${FORMATO_ENTERO.format(rechazoRango.cajas20kgRechazadasManejo)} cajas de 20kg · semanas ${semanaDesde}-${semanaHasta} · ${fincaFiltro ?? 'todas las fincas'}`
                : undefined
            }
            nota="Falta importar el rechazo (Catálogo → Rechazos)."
          />
          <TarjetaKpi
            titulo="Cajas exportadas"
            valor={cajasExportadasCajaACaja !== null ? `${FORMATO_ENTERO.format(cajasExportadasCajaACaja)} cajas` : null}
            detalle={
              cajasExportadas20kg !== null
                ? `${FORMATO_ENTERO.format(cajasExportadas20kg)} cajas de 20kg${hayDatosRechazo ? '' : ' · sin descontar rechazo (falta importarlo en Catálogo → Rechazos)'}`
                : undefined
            }
          />
          <TarjetaKpi
            titulo="Cumplimiento plan semanal"
            valor={cumplimientoPlanSemanal !== null ? `${FORMATO_PORCENTAJE.format(cumplimientoPlanSemanal)}%` : null}
            detalle={
              cumplimientoPlanSemanal !== null && rangoPlanProducido && rangoPlanMeta
                ? `${FORMATO_ENTERO.format(rangoPlanProducido.cajas20kg)} de ${FORMATO_ENTERO.format(rangoPlanMeta.cajas20kgPlan)} cajas 20kg del plan · ${
                    semanaPlanFiltro ? `semana ${semanaPlanFiltro}` : 'todas las semanas'
                  }`
                : undefined
            }
            nota="Falta programar cajas 20kg en el Plan general para esta semana."
            badge={
              cumplimientoPlanSemanal !== null
                ? { texto: cumplimientoPlanSemanal >= 100 ? 'En meta' : 'Atención', tono: cumplimientoPlanSemanal >= 100 ? 'bien' : 'atencion' }
                : undefined
            }
          >
            <select
              value={semanaPlanFiltro ?? ''}
              onChange={(e) => setSemanaPlanFiltro(e.target.value ? Number(e.target.value) : null)}
              className="mt-2 w-fit rounded-md border border-gray-200 px-1.5 py-0.5 text-xs text-gray-700 focus:outline-none"
              title="Semana a revisar en esta tarjeta"
            >
              <option value="">Todas las semanas</option>
              {SEMANAS_DISPONIBLES.map((s) => (
                <option key={s} value={s}>
                  Semana {s}
                </option>
              ))}
            </select>
          </TarjetaKpi>
        </div>
      </div>

      <div className="mt-8">
        {grupoAbierto ? (
          <>
            <button
              type="button"
              onClick={regresar}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-banex-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-900"
            >
              ← Accesos rápidos
            </button>
            <h2 className="mt-2 flex items-center gap-2 text-lg font-bold text-banex-900">
              <span>{grupoAbierto.icono}</span>
              {grupoAbierto.titulo}
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {grupoAbierto.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-banex-300 hover:shadow-md"
                >
                  <span className="shrink-0 text-xl">{item.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-banex-900 group-hover:text-banex-700">{item.label}</span>
                    {DESCRIPCIONES[item.to] && <span className="mt-0.5 block text-xs text-gray-500">{DESCRIPCIONES[item.to]}</span>}
                  </span>
                </Link>
              ))}
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold text-banex-900">Accesos rápidos</h2>
            <p className="text-sm text-gray-500">Elige una carpeta para ver sus menús.</p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {grupos.map((grupo) => (
                <button
                  key={grupo.id}
                  type="button"
                  onClick={() => navigate(`/?carpeta=${grupo.id}`)}
                  className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-white p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-banex-300 hover:shadow-md"
                >
                  <span className="shrink-0 text-2xl">{grupo.icono}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-banex-900 group-hover:text-banex-700">{grupo.titulo}</span>
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {grupo.items.length} menú{grupo.items.length === 1 ? '' : 's'}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
