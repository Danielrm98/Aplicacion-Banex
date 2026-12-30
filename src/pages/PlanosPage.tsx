import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useFincas } from '../lib/useFincas'
import { usePerfil } from '../lib/usePerfil'
import { usePerfiles } from '../lib/usePerfiles'
import { esFincaUnificadaVieja } from '../lib/fincasUnificadas'
import { posicionFinca } from '../lib/ordenFincas'
import { usePlanosFinca, subirPlanoFinca, eliminarPlanoFinca, urlPlanoFinca, type PlanoFinca } from '../lib/usePlanosFinca'
import { useEvaluacionesLabor, type Calificacion } from '../lib/useEvaluacionesLabor'
import { kmzOKmlAGeoJson, combinarFeatureCollections } from '../lib/kmzParser'
import { fechaLocalHoy } from '../lib/fechaLocal'
import MapaFinca, { type PuntoMapaFinca } from '../components/MapaFinca'

const EXTENSIONES_ACEPTADAS = '.kmz,.kml,.pdf,.jpg,.jpeg,.png'

const COLOR_CALIFICACION: Record<Calificacion, string> = {
  bien: '#16a34a',
  regular: '#d97706',
  malo: '#dc2626',
}

const LABEL_CALIFICACION: Record<Calificacion, string> = { bien: 'Bien', regular: 'Regular', malo: 'Malo' }

function formatoFecha(fechaIso: string): string {
  return new Date(fechaIso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })
}

function esArchivoMapa(nombre: string): boolean {
  const extension = nombre.split('.').pop()?.toLowerCase() ?? ''
  return extension === 'kmz' || extension === 'kml'
}

function nombreLoteDeArchivo(nombre: string): string {
  return nombre.replace(/\.(kmz|kml)$/i, '')
}

type VistaMapa = { tipo: 'uno'; plano: PlanoFinca } | { tipo: 'general' }

export default function PlanosPage() {
  const { fincas } = useFincas()
  const { perfil } = usePerfil()
  const esAdmin = perfil?.rol === 'admin'

  const fincasOrdenadas = useMemo(
    () =>
      fincas
        .filter((f) => !esFincaUnificadaVieja(f.nombre))
        .sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincas],
  )

  const [finca, setFinca] = useState<string>('')
  const fincaActual = finca || fincasOrdenadas[0]?.nombre || ''

  const { planos, loading, error, refetch } = usePlanosFinca(fincaActual)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [subiendo, setSubiendo] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function subirArchivo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !fincaActual) return
    setErrorMsg(null)
    setSubiendo(true)
    try {
      await subirPlanoFinca(fincaActual, file)
      await refetch()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo subir el archivo.')
    } finally {
      setSubiendo(false)
    }
  }

  const planosMapa = useMemo(() => planos.filter((p) => esArchivoMapa(p.nombre)), [planos])

  const [vistaMapa, setVistaMapa] = useState<VistaMapa | null>(null)
  const [geojsonMapa, setGeojsonMapa] = useState<GeoJSON.FeatureCollection | null>(null)
  const [cargandoMapa, setCargandoMapa] = useState(false)
  const [errorMapa, setErrorMapa] = useState<string | null>(null)
  // El mapa arranca mostrando el recorrido de hoy (limpio cada día); desde
  // acá se puede elegir un día anterior para ver su historial.
  const [fechaMapa, setFechaMapa] = useState(() => fechaLocalHoy())

  const { evaluaciones } = useEvaluacionesLabor({
    finca: vistaMapa ? fincaActual : undefined,
    desde: vistaMapa ? fechaMapa : undefined,
    hasta: vistaMapa ? fechaMapa : undefined,
  })
  const { perfiles } = usePerfiles()
  const nombrePorOperario = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const p of perfiles) mapa.set(p.user_id, p.nombre || p.usuario)
    return mapa
  }, [perfiles])

  const puntosEvaluaciones: PuntoMapaFinca[] = useMemo(
    () =>
      evaluaciones
        .filter((ev) => ev.latitud !== null && ev.longitud !== null)
        .slice()
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((ev) => ({
          lat: ev.latitud as number,
          lng: ev.longitud as number,
          color: COLOR_CALIFICACION[ev.calificacion],
          detalle: {
            Lote: ev.lote,
            Labor: ev.labor,
            Calificación: LABEL_CALIFICACION[ev.calificacion],
            ...(ev.comentario ? { Comentario: ev.comentario } : {}),
            Operario: nombrePorOperario.get(ev.operario_id) ?? '—',
            Hora: new Date(ev.created_at).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }),
          },
        })),
    [evaluaciones, nombrePorOperario],
  )

  async function geojsonDePlano(plano: PlanoFinca): Promise<GeoJSON.FeatureCollection> {
    const url = await urlPlanoFinca(plano.storage_path)
    const respuesta = await fetch(url)
    if (!respuesta.ok) throw new Error(`No se pudo descargar "${plano.nombre}".`)
    const blob = await respuesta.blob()
    return kmzOKmlAGeoJson(blob)
  }

  async function abrirMapa(vista: VistaMapa) {
    setVistaMapa(vista)
    setGeojsonMapa(null)
    setErrorMapa(null)
    setFechaMapa(fechaLocalHoy())
    setCargandoMapa(true)
    try {
      const lista = vista.tipo === 'uno' ? [vista.plano] : planosMapa
      const colecciones = await Promise.all(
        lista.map(async (plano) => ({ etiqueta: nombreLoteDeArchivo(plano.nombre), geojson: await geojsonDePlano(plano) })),
      )
      setGeojsonMapa(combinarFeatureCollections(colecciones))
    } catch (err) {
      setErrorMapa(err instanceof Error ? err.message : 'No se pudo abrir el mapa.')
    } finally {
      setCargandoMapa(false)
    }
  }

  function cerrarMapa() {
    setVistaMapa(null)
    setGeojsonMapa(null)
    setErrorMapa(null)
  }

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Planos</h1>
      <p className="mb-6 text-sm text-gray-500">
        Mapas y KMZ de cada finca. Un KMZ se abre con todo su detalle en Google Earth o Google Maps al descargarlo. Si
        subes un KMZ por lote, "Ver mapa general" los junta a todos, cada uno con su propio color, en el mismo mapa.
      </p>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Finca</span>
          <select
            value={fincaActual}
            onChange={(e) => setFinca(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          >
            {fincasOrdenadas.map((f) => (
              <option key={f.nombre} value={f.nombre}>
                {f.nombre}
              </option>
            ))}
          </select>
        </label>

        {esAdmin && (
          <div>
            <input ref={fileInputRef} type="file" accept={EXTENSIONES_ACEPTADAS} hidden onChange={subirArchivo} />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={subiendo || !fincaActual}
              className="rounded-lg bg-banex-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
            >
              {subiendo ? 'Subiendo...' : '+ Subir plano'}
            </button>
          </div>
        )}

        {planosMapa.length > 0 && (
          <button
            onClick={() => abrirMapa({ tipo: 'general' })}
            className="rounded-lg border border-banex-200 bg-banex-50 px-4 py-2 text-sm font-semibold text-banex-700 shadow-sm transition-colors hover:bg-banex-100"
          >
            Ver mapa general ({planosMapa.length} {planosMapa.length === 1 ? 'lote' : 'lotes'})
          </button>
        )}
      </div>

      {errorMsg && <p className="mb-4 text-sm text-red-600">{errorMsg}</p>}

      {vistaMapa ? (
        <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-gray-900">
              {vistaMapa.tipo === 'general'
                ? `Mapa general de ${fincaActual} (${planosMapa.length} ${planosMapa.length === 1 ? 'lote' : 'lotes'})`
                : vistaMapa.plano.nombre}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm">
                <span className="mb-1 block text-gray-600">Recorrido del día</span>
                <input
                  type="date"
                  value={fechaMapa}
                  max={fechaLocalHoy()}
                  onChange={(e) => setFechaMapa(e.target.value)}
                  className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
                />
              </label>
              <button
                onClick={cerrarMapa}
                className="rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
              >
                Cerrar mapa
              </button>
            </div>
          </div>
          {cargandoMapa ? (
            <p className="py-8 text-center text-sm text-gray-500">Cargando mapa...</p>
          ) : errorMapa ? (
            <p className="py-8 text-center text-sm text-red-600">{errorMapa}</p>
          ) : (
            <>
              {puntosEvaluaciones.length === 0 && (
                <p className="mb-2 text-sm text-gray-500">
                  Ningún punto de evaluación registrado ese día en esta finca.
                </p>
              )}
              <MapaFinca geojson={geojsonMapa} puntos={puntosEvaluaciones} />
            </>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
          {loading ? (
            <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
          ) : error ? (
            <p className="py-8 text-center text-sm text-red-600">{error}</p>
          ) : planos.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              Todavía no hay planos subidos para {fincaActual || 'esta finca'}.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {planos.map((plano) => (
                <FilaPlano
                  key={plano.id}
                  plano={plano}
                  esAdmin={esAdmin}
                  onChanged={refetch}
                  onVerMapa={esArchivoMapa(plano.nombre) ? () => abrirMapa({ tipo: 'uno', plano }) : undefined}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function FilaPlano({
  plano,
  esAdmin,
  onChanged,
  onVerMapa,
}: {
  plano: PlanoFinca
  esAdmin: boolean
  onChanged: () => void
  onVerMapa?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  async function abrir() {
    setErrorMsg(null)
    setBusy(true)
    // Se abre la pestaña vacía ya, en el mismo instante del toque, y recién
    // ahí se le asigna la URL firmada: si se espera a tener la URL antes de
    // abrir, el celular deja de reconocer esto como una acción directa del
    // usuario y silenciosamente la baja a una simple descarga en vez de
    // ofrecer abrirla con Google Earth/Maps.
    const ventana = window.open('', '_blank')
    try {
      const url = await urlPlanoFinca(plano.storage_path)
      if (ventana) ventana.location.href = url
      else window.location.href = url
    } catch (err) {
      ventana?.close()
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo abrir el archivo.')
    } finally {
      setBusy(false)
    }
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar "${plano.nombre}"?`)) return
    setErrorMsg(null)
    setBusy(true)
    try {
      await eliminarPlanoFinca(plano.id, plano.storage_path)
      onChanged()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar el archivo.')
      setBusy(false)
    }
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div>
        <p className="text-sm font-medium text-gray-900">{plano.nombre}</p>
        <p className="text-xs text-gray-500">Subido el {formatoFecha(plano.created_at)}</p>
        {errorMsg && <p className="mt-1 text-xs text-red-600">{errorMsg}</p>}
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={abrir}
          disabled={busy}
          className="rounded-md border border-banex-200 bg-banex-50 px-3 py-1.5 text-xs font-medium text-banex-700 transition-colors hover:bg-banex-100 disabled:opacity-50"
        >
          Descargar/Abrir
        </button>
        {onVerMapa && (
          <button
            onClick={onVerMapa}
            className="rounded-md border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
          >
            Ver solo este lote
          </button>
        )}
        {esAdmin && (
          <button
            onClick={eliminar}
            disabled={busy}
            className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
          >
            Eliminar
          </button>
        )}
      </div>
    </li>
  )
}
