import { useMemo, useState } from 'react'
import { usePerfil, puedeEscribir } from '../lib/usePerfil'
import { usePerfiles } from '../lib/usePerfiles'
import { useFincas } from '../lib/useFincas'
import { useLotes } from '../lib/useLotes'
import { useLaboresEvaluacion } from '../lib/useLaboresEvaluacion'
import {
  registrarEvaluacionLabor,
  eliminarEvaluacionLabor,
  useEvaluacionesDeHoy,
  useEvaluacionesLabor,
  type Calificacion,
  type EvaluacionLabor,
} from '../lib/useEvaluacionesLabor'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { MENSAJE_SIN_UBICACION } from '../lib/ubicacionDispositivo'
import TabButton from '../components/TabButton'

const CALIFICACIONES: { valor: Calificacion; label: string; clase: string }[] = [
  { valor: 'bien', label: 'Bien', clase: 'bg-green-100 text-green-800 border-green-300' },
  { valor: 'regular', label: 'Regular', clase: 'bg-amber-100 text-amber-800 border-amber-300' },
  { valor: 'malo', label: 'Malo', clase: 'bg-red-100 text-red-800 border-red-300' },
]

function colorCalificacion(c: Calificacion): string {
  if (c === 'bien') return 'text-green-700 bg-green-50 border-green-200'
  if (c === 'regular') return 'text-amber-700 bg-amber-50 border-amber-200'
  return 'text-red-700 bg-red-50 border-red-200'
}

function labelCalificacion(c: Calificacion): string {
  return c === 'bien' ? 'Bien' : c === 'regular' ? 'Regular' : 'Malo'
}

function fechaHace(dias: number): string {
  const d = new Date()
  d.setDate(d.getDate() - dias)
  return d.toISOString().slice(0, 10)
}

export default function EvaluacionesPage() {
  const { perfil, fincas: fincasAsignadas, loading: loadingPerfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const vePanelAdmin = perfil?.rol === 'admin' || perfil?.rol === 'admin_lectura'
  const [vista, setVista] = useState<'registrar' | 'seguimiento'>(escritura ? 'registrar' : 'seguimiento')

  if (loadingPerfil) {
    return <p className="py-16 text-center text-sm text-gray-500">Cargando...</p>
  }

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Evaluación de labores</h1>
      <p className="mb-4 text-sm text-gray-500">
        Califica cada labor (Bien/Regular/Malo) a medida que recorres los lotes. No es necesario evaluar todas:
        registra solo las que vayas revisando.
      </p>

      {escritura && vePanelAdmin && (
        <div className="mb-6 flex gap-1 border-b border-gray-200">
          <TabButton active={vista === 'registrar'} onClick={() => setVista('registrar')}>
            Registrar
          </TabButton>
          <TabButton active={vista === 'seguimiento'} onClick={() => setVista('seguimiento')}>
            Seguimiento
          </TabButton>
        </div>
      )}

      {vista === 'registrar' && escritura ? (
        <RegistrarEvaluacionTab esOperador={perfil?.rol === 'operador'} fincasAsignadas={fincasAsignadas} />
      ) : (
        <SeguimientoTab />
      )}
    </div>
  )
}

function RegistrarEvaluacionTab({ esOperador, fincasAsignadas }: { esOperador: boolean; fincasAsignadas: string[] }) {
  const { fincas: todasLasFincas } = useFincas()
  const { lotes } = useLotes()
  const { labores } = useLaboresEvaluacion()
  const { evaluaciones: evaluacionesHoy, loading: loadingHoy, refetch: refetchHoy } = useEvaluacionesDeHoy()

  const fincas = esOperador ? todasLasFincas.filter((f) => fincasAsignadas.includes(f.nombre)) : todasLasFincas
  const laboresActivas = labores.filter((l) => l.activo)

  const [busquedaLabor, setBusquedaLabor] = useState('')
  const laboresSugeridas = laboresActivas
    .filter((l) => l.nombre.toLowerCase().includes(busquedaLabor.trim().toLowerCase()))
    .sort((a, b) => a.nombre.localeCompare(b.nombre))

  const [finca, setFinca] = useState('')
  const fincaActual = finca || fincas[0]?.nombre || ''
  const lotesFinca = lotes.filter((l) => l.finca === fincaActual)

  const [lote, setLote] = useState('')
  const loteActual = lote || lotesFinca[0]?.nombre || ''

  const [laborSeleccionada, setLaborSeleccionada] = useState<string | null>(null)
  const [calificacion, setCalificacion] = useState<Calificacion | null>(null)
  const [comentario, setComentario] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [avisoUbicacion, setAvisoUbicacion] = useState<string | null>(null)

  function elegirLabor(nombre: string) {
    setLaborSeleccionada(nombre)
    setBusquedaLabor('')
    setCalificacion(null)
    setComentario('')
    setErrorMsg(null)
    setAvisoUbicacion(null)
  }

  async function guardar() {
    if (!laborSeleccionada || !calificacion || !fincaActual || !loteActual) return
    if (calificacion !== 'bien' && comentario.trim() === '') {
      setErrorMsg('Escribe un comentario: es obligatorio cuando la calificación no es "Bien".')
      return
    }
    setErrorMsg(null)
    setAvisoUbicacion(null)
    setGuardando(true)
    try {
      const { motivoSinUbicacion } = await registrarEvaluacionLabor({
        finca: fincaActual,
        lote: loteActual,
        labor: laborSeleccionada,
        calificacion,
        comentario: comentario.trim() || null,
      })
      setLaborSeleccionada(null)
      setCalificacion(null)
      setComentario('')
      if (motivoSinUbicacion) setAvisoUbicacion(MENSAJE_SIN_UBICACION[motivoSinUbicacion])
      await refetchHoy()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la evaluación.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div>
      <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Finca</span>
            <select
              value={fincaActual}
              onChange={(e) => {
                setFinca(e.target.value)
                setLote('')
              }}
              className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
            >
              {fincas.map((f) => (
                <option key={f.nombre} value={f.nombre}>
                  {f.nombre}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Lote</span>
            <select
              value={loteActual}
              onChange={(e) => setLote(e.target.value)}
              disabled={lotesFinca.length === 0}
              className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
            >
              {lotesFinca.map((l) => (
                <option key={l.id} value={l.nombre}>
                  {l.nombre}
                </option>
              ))}
            </select>
          </label>
        </div>

        {fincas.length === 0 ? (
          <p className="text-sm text-gray-500">No tienes fincas asignadas todavía.</p>
        ) : lotesFinca.length === 0 ? (
          <p className="text-sm text-gray-500">
            "{fincaActual}" todavía no tiene lotes en el catálogo. Pide al administrador que los agregue en Catálogo →
            Lotes.
          </p>
        ) : (
          <>
            <p className="mb-2 text-sm font-medium text-gray-700">Elige la labor a evaluar</p>
            <input
              type="text"
              value={busquedaLabor}
              onChange={(e) => setBusquedaLabor(e.target.value)}
              placeholder="Buscar labor..."
              className="mb-3 w-full max-w-xs rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
            />
            {busquedaLabor.trim() === '' ? (
              <p className="mb-4 text-sm text-gray-400">Escribe para buscar la labor.</p>
            ) : laboresSugeridas.length === 0 ? (
              <p className="mb-4 text-sm text-gray-400">Ninguna labor coincide con "{busquedaLabor}".</p>
            ) : (
              <div className="mb-4 flex flex-wrap gap-2">
                {laboresSugeridas.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => elegirLabor(l.nombre)}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                      laborSeleccionada === l.nombre
                        ? 'border-banex-500 bg-banex-50 text-banex-700'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-banex-300 hover:bg-banex-50'
                    }`}
                  >
                    {l.nombre}
                  </button>
                ))}
              </div>
            )}

            {avisoUbicacion && (
              <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                {avisoUbicacion}
              </p>
            )}

            {laborSeleccionada && (
              <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                <p className="mb-2 text-sm font-medium text-gray-700">Calificación de "{laborSeleccionada}"</p>
                <div className="mb-3 flex flex-wrap gap-2">
                  {CALIFICACIONES.map((c) => (
                    <button
                      key={c.valor}
                      onClick={() => setCalificacion(c.valor)}
                      className={`rounded-lg border px-4 py-1.5 text-sm font-semibold transition-colors ${
                        calificacion === c.valor ? c.clase : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-100'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <label className="mb-3 block text-sm">
                  <span className="mb-1 block text-gray-600">
                    Comentario {calificacion && calificacion !== 'bien' ? '(obligatorio)' : '(opcional)'}
                  </span>
                  <textarea
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:outline-none focus:ring-2 focus:ring-banex-500/20"
                    placeholder="Ej. se encontró maleza alta en el callejón 3"
                  />
                </label>
                {errorMsg && <p className="mb-2 text-sm text-red-600">{errorMsg}</p>}
                <button
                  onClick={guardar}
                  disabled={!calificacion || guardando}
                  className="rounded-lg bg-banex-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : 'Registrar evaluación'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <p className="mb-3 text-sm font-semibold text-gray-700">Evaluaciones de hoy ({evaluacionesHoy.length})</p>
        {loadingHoy ? (
          <p className="py-4 text-center text-sm text-gray-500">Cargando...</p>
        ) : evaluacionesHoy.length === 0 ? (
          <p className="py-4 text-center text-sm text-gray-500">Todavía no has registrado ninguna evaluación hoy.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {evaluacionesHoy.map((ev) => (
              <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="text-sm text-gray-900">
                    <span className="font-medium">{ev.labor}</span> — {ev.finca} / Lote {ev.lote}
                  </p>
                  {ev.comentario && <p className="text-xs text-gray-500">{ev.comentario}</p>}
                </div>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${colorCalificacion(ev.calificacion)}`}>
                  {labelCalificacion(ev.calificacion)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function SeguimientoTab() {
  const { perfil } = usePerfil()
  const esAdmin = perfil?.rol === 'admin'
  const { fincas } = useFincas()
  const { perfiles } = usePerfiles()
  const nombrePorOperario = useMemo(() => {
    const mapa = new Map<string, string>()
    for (const p of perfiles) mapa.set(p.user_id, p.nombre || p.usuario)
    return mapa
  }, [perfiles])

  const [finca, setFinca] = useState('')
  const [calificacion, setCalificacion] = useState<Calificacion | ''>('')
  const [desde, setDesde] = useState(() => fechaHace(30))
  const [hasta, setHasta] = useState(() => fechaLocalHoy())
  const [soloPendientes, setSoloPendientes] = useState(false)

  const { evaluaciones, loading, error, refetch } = useEvaluacionesLabor({
    finca: finca || undefined,
    calificacion: calificacion || undefined,
    desde,
    hasta,
  })

  // Conteo por operario (bien/regular/malo), sin importar el toggle "solo
  // pendientes" de abajo: sirve para ver de un vistazo si cada operario
  // está haciendo el seguimiento en campo, no solo lo que falta corregir.
  const resumenPorOperario = useMemo(() => {
    const mapa = new Map<string, { bien: number; regular: number; malo: number }>()
    for (const ev of evaluaciones) {
      const stats = mapa.get(ev.operario_id) ?? { bien: 0, regular: 0, malo: 0 }
      stats[ev.calificacion] += 1
      mapa.set(ev.operario_id, stats)
    }
    return Array.from(mapa.entries())
      .map(([operarioId, stats]) => ({
        operarioId,
        nombre: nombrePorOperario.get(operarioId) ?? '—',
        ...stats,
        total: stats.bien + stats.regular + stats.malo,
      }))
      .sort((a, b) => b.total - a.total)
  }, [evaluaciones, nombrePorOperario])

  const filas = soloPendientes ? evaluaciones.filter((e) => e.calificacion !== 'bien') : evaluaciones

  return (
    <div>
      <div className="mb-4 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <p className="mb-3 text-sm font-semibold text-gray-700">
          Resumen por operario ({evaluaciones.length} evaluaciones en el rango elegido)
        </p>
        {resumenPorOperario.length === 0 ? (
          <p className="text-sm text-gray-500">Sin evaluaciones en este rango.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-1.5 pr-3 font-medium">Operario</th>
                  <th className="py-1.5 pr-3 font-medium">Total</th>
                  <th className="py-1.5 pr-3 font-medium">Bien</th>
                  <th className="py-1.5 pr-3 font-medium">Regular</th>
                  <th className="py-1.5 pr-3 font-medium">Malo</th>
                </tr>
              </thead>
              <tbody>
                {resumenPorOperario.map((r) => (
                  <tr key={r.operarioId} className="border-b border-gray-100">
                    <td className="py-1.5 pr-3 font-medium text-gray-900">{r.nombre}</td>
                    <td className="py-1.5 pr-3">{r.total}</td>
                    <td className="py-1.5 pr-3 text-green-700">{r.bien}</td>
                    <td className="py-1.5 pr-3 text-amber-700">{r.regular}</td>
                    <td className="py-1.5 pr-3 text-red-700">{r.malo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Finca</span>
          <select
            value={finca}
            onChange={(e) => setFinca(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          >
            <option value="">Todas</option>
            {fincas.map((f) => (
              <option key={f.nombre} value={f.nombre}>
                {f.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Calificación</span>
          <select
            value={calificacion}
            onChange={(e) => setCalificacion(e.target.value as Calificacion | '')}
            disabled={soloPendientes}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20 disabled:opacity-50"
          >
            <option value="">Todas</option>
            <option value="bien">Bien</option>
            <option value="regular">Regular</option>
            <option value="malo">Malo</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Desde</span>
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Hasta</span>
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} />
          Solo pendientes (Regular o Malo)
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : filas.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">Ninguna evaluación coincide con estos filtros.</p>
        ) : (
          <table className="w-full min-w-[800px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                <th className="py-1.5 px-2 font-medium">Fecha</th>
                <th className="py-1.5 px-2 font-medium">Finca</th>
                <th className="py-1.5 px-2 font-medium">Lote</th>
                <th className="py-1.5 px-2 font-medium">Labor</th>
                <th className="py-1.5 px-2 font-medium">Calificación</th>
                <th className="py-1.5 px-2 font-medium">Comentario</th>
                <th className="py-1.5 px-2 font-medium">Operario</th>
                <th className="py-1.5 px-2 font-medium">Ubicación</th>
                {esAdmin && <th className="py-1.5 px-2 font-medium"></th>}
              </tr>
            </thead>
            <tbody>
              {filas.map((ev) => (
                <FilaSeguimiento
                  key={ev.id}
                  ev={ev}
                  nombreOperario={nombrePorOperario.get(ev.operario_id) ?? '—'}
                  esAdmin={esAdmin}
                  onEliminado={refetch}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function FilaSeguimiento({
  ev,
  nombreOperario,
  esAdmin,
  onEliminado,
}: {
  ev: EvaluacionLabor
  nombreOperario: string
  esAdmin: boolean
  onEliminado: () => void
}) {
  const [eliminando, setEliminando] = useState(false)

  async function eliminar() {
    if (!confirm(`¿Eliminar esta evaluación de "${ev.labor}" en ${ev.finca} / Lote ${ev.lote}?`)) return
    setEliminando(true)
    try {
      await eliminarEvaluacionLabor(ev.id)
      onEliminado()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar la evaluación.')
      setEliminando(false)
    }
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 px-2 whitespace-nowrap">{new Date(ev.created_at).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })}</td>
      <td className="py-1.5 px-2">{ev.finca}</td>
      <td className="py-1.5 px-2">{ev.lote}</td>
      <td className="py-1.5 px-2">{ev.labor}</td>
      <td className="py-1.5 px-2">
        <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${colorCalificacion(ev.calificacion)}`}>
          {labelCalificacion(ev.calificacion)}
        </span>
      </td>
      <td className="py-1.5 px-2 max-w-[220px]">{ev.comentario ?? '—'}</td>
      <td className="py-1.5 px-2">{nombreOperario}</td>
      <td className="py-1.5 px-2 whitespace-nowrap">
        {ev.latitud !== null && ev.longitud !== null ? (
          <>
            <a
              href={`https://www.google.com/maps?q=${ev.latitud},${ev.longitud}`}
              target="_blank"
              rel="noreferrer"
              className="text-banex-600 underline hover:text-banex-800"
            >
              Ver ubicación
            </a>
            {ev.precision_metros !== null && (
              <span className="ml-1 text-gray-400">(±{Math.round(ev.precision_metros)} m)</span>
            )}
          </>
        ) : (
          <span className="text-gray-400" title="El celular no pudo obtener la ubicación al registrar esta evaluación.">
            Sin ubicación
          </span>
        )}
      </td>
      {esAdmin && (
        <td className="py-1.5 px-2 whitespace-nowrap">
          <button
            onClick={eliminar}
            disabled={eliminando}
            className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
          >
            Eliminar
          </button>
        </td>
      )}
    </tr>
  )
}
