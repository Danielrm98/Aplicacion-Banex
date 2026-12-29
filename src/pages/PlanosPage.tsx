import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useFincas } from '../lib/useFincas'
import { usePerfil } from '../lib/usePerfil'
import { esFincaUnificadaVieja } from '../lib/fincasUnificadas'
import { posicionFinca } from '../lib/ordenFincas'
import { usePlanosFinca, subirPlanoFinca, eliminarPlanoFinca, urlPlanoFinca, type PlanoFinca } from '../lib/usePlanosFinca'

const EXTENSIONES_ACEPTADAS = '.kmz,.kml,.pdf,.jpg,.jpeg,.png'

function formatoFecha(fechaIso: string): string {
  return new Date(fechaIso).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })
}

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

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Planos</h1>
      <p className="mb-6 text-sm text-gray-500">
        Mapas y KMZ de cada finca. Un KMZ se abre con todo su detalle en Google Earth o Google Maps al descargarlo.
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
      </div>

      {errorMsg && <p className="mb-4 text-sm text-red-600">{errorMsg}</p>}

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
              <FilaPlano key={plano.id} plano={plano} esAdmin={esAdmin} onChanged={refetch} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function FilaPlano({ plano, esAdmin, onChanged }: { plano: PlanoFinca; esAdmin: boolean; onChanged: () => void }) {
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
