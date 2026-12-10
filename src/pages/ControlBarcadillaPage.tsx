import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import { usePerfil } from '../lib/usePerfil'
import { useFincas } from '../lib/useFincas'
import { useLotes } from '../lib/useLotes'
import { colorCintaDe, semanaEmbolseDeEdad, ESTILO_CINTA } from '../lib/cintaEmbolse'
import { getIsoWeek, getIsoYear } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { obtenerFincaActual, guardarFincaActual } from '../lib/fincaActual'
import { posicionFinca } from '../lib/ordenFincas'
import { conLimite } from '../lib/promesaConLimite'
import { esErrorDeRed, LIMITE_ENVIO_MS } from '../lib/colaRegistros'
import { agregarViajeACola, enviarViaje, eliminarViaje, descartarViajePendiente } from '../lib/colaBarcadilla'
import { useBarcadillaPendientes } from '../lib/useBarcadillaPendientes'
import { useBarcadillaViajes } from '../lib/useBarcadillaViajes'
import { agregarCuadrillaACola, enviarCuadrilla, eliminarCuadrilla, descartarCuadrillaPendiente } from '../lib/colaBarcadillaCuadrilla'
import { useBarcadillaCuadrillaPendientes } from '../lib/useBarcadillaCuadrillaPendientes'
import { useBarcadillaCuadrilla } from '../lib/useBarcadillaCuadrilla'
import { agregarResponsableACola, enviarResponsable } from '../lib/colaBarcadillaResponsable'
import { useBarcadillaResponsablePendientes } from '../lib/useBarcadillaResponsablePendientes'
import { useBarcadillaResponsable } from '../lib/useBarcadillaResponsable'
import type { BarcadillaResponsableInput } from '../types/barcadillaResponsable'
import FirmaCanvas, { type FirmaCanvasRef } from '../components/FirmaCanvas'
import {
  EDADES_BARCADILLA,
  RAZONES_RECHAZO,
  type BarcadillaViaje,
  type BarcadillaViajeInput,
  type BarcadillaViajeConRecusados,
  type BarcadillaRecusadoDetalle,
  type EdadBarcadilla,
} from '../types/barcadillaViaje'
import { ROLES_CUADRILLA, type BarcadillaCuadrilla, type BarcadillaCuadrillaInput, type RolCuadrilla } from '../types/barcadillaCuadrilla'
import {
  exportBarcadillaToExcel,
  exportBarcadillaToPdf,
  type ColumnaEdadExport,
  type FilaViajeExport,
  type FilaConsolidadoLoteExport,
  type ColumnaRecusadoExport,
  type FilaConsolidadoRecusadoExport,
} from '../lib/exportUtils'
import TabButton from '../components/TabButton'
import type { Finca } from '../types/finca'
import type { Lote } from '../types/lote'

function horaActualComponentes(): { h: string; m: string; ampm: 'AM' | 'PM' } {
  const d = new Date()
  const h24 = d.getHours()
  const ampm: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return { h: String(h12).padStart(2, '0'), m: String(d.getMinutes()).padStart(2, '0'), ampm }
}

function normalizarHora12(valor: string): string {
  const n = Number(valor)
  if (!valor || Number.isNaN(n)) return '12'
  return String(Math.min(12, Math.max(1, Math.round(n)))).padStart(2, '0')
}

function normalizarMinutos(valor: string): string {
  const n = Number(valor)
  if (!valor || Number.isNaN(n)) return '00'
  return String(Math.min(59, Math.max(0, Math.round(n)))).padStart(2, '0')
}

function horaDesde12(h: string, m: string, ampm: 'AM' | 'PM'): string {
  let h24 = Number(h) % 12
  if (ampm === 'PM') h24 += 12
  return `${String(h24).padStart(2, '0')}:${String(Number(m) || 0).padStart(2, '0')}`
}

function formatoHora12(hora24: string | null): string {
  if (!hora24) return '—'
  const [hStr, mStr] = hora24.split(':')
  const h24 = Number(hStr)
  const ampm = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${String(h12).padStart(2, '0')}:${mStr?.slice(0, 2) ?? '00'} ${ampm}`
}

const inputClase =
  'w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20 disabled:cursor-not-allowed disabled:opacity-60'

export default function ControlBarcadillaPage() {
  const { session } = useAuth()
  const { perfil, fincas: fincasAsignadas } = usePerfil()
  const esOperador = perfil?.rol === 'operador'
  const { fincas: todasLasFincas } = useFincas()
  const fincasDisponibles = esOperador ? todasLasFincas.filter((f) => fincasAsignadas.includes(f.nombre)) : todasLasFincas
  const fincasOrdenadas = useMemo(
    () => [...fincasDisponibles].sort((a, b) => posicionFinca(a.nombre) - posicionFinca(b.nombre)),
    [fincasDisponibles],
  )
  const fincaUnicaOperador = esOperador && fincasAsignadas.length === 1 ? fincasAsignadas[0] : null

  const [fincaSeleccionada, setFincaSeleccionada] = useState('')
  const [fecha, setFecha] = useState(fechaLocalHoy())

  useEffect(() => {
    if (fincaUnicaOperador) {
      if (fincaSeleccionada !== fincaUnicaOperador) setFincaSeleccionada(fincaUnicaOperador)
      return
    }
    if (fincasDisponibles.length === 0) return
    if (fincaSeleccionada && fincasDisponibles.some((f) => f.nombre === fincaSeleccionada)) return
    const guardada = obtenerFincaActual()
    if (guardada && fincasDisponibles.some((f) => f.nombre === guardada)) setFincaSeleccionada(guardada)
  }, [fincaUnicaOperador, fincasDisponibles, fincaSeleccionada])

  function elegirFinca(nombre: string) {
    setFincaSeleccionada(nombre)
    guardarFincaActual(nombre)
  }

  const { lotes, loading: loadingLotes } = useLotes()
  const lotesFinca = useMemo(
    () => [...lotes.filter((l) => l.finca === fincaSeleccionada)].sort((a, b) => a.nombre.localeCompare(b.nombre, undefined, { numeric: true })),
    [lotes, fincaSeleccionada],
  )

  const finca = fincasOrdenadas.find((f) => f.nombre === fincaSeleccionada) ?? null

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Control de barcadilla</h1>
      <p className="mb-6 text-sm text-gray-500">
        Registra cada viaje que trae racimos del lote al punto de acopio durante el día de proceso: hora, lote,
        garruchero y cuántos racimos de cada edad (7 a 12 semanas) trajo. El color de cinta de cada edad se calcula
        solo, según la semana de hoy. Al final del día, abajo queda el consolidado lote a lote.
      </p>

      <div className="mb-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Finca</span>
          <select
            value={fincaSeleccionada}
            disabled={!!fincaUnicaOperador}
            onChange={(e) => elegirFinca(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {!fincaUnicaOperador && <option value="">Selecciona una finca</option>}
            {fincasOrdenadas.map((f) => (
              <option key={f.nombre} value={f.nombre}>
                {f.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm">
          <span className="mb-1 block text-gray-600">Fecha</span>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20"
          />
        </label>
      </div>

      {loadingLotes ? (
        <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
      ) : !finca ? (
        <p className="py-8 text-center text-sm text-gray-500">Selecciona una finca.</p>
      ) : lotesFinca.length === 0 ? (
        <p className="rounded-xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-500 shadow-sm">
          Esta finca todavía no tiene lotes. Créalos en Catálogo → Lotes.
        </p>
      ) : (
        <PanelBarcadilla key={`${finca.nombre}-${fecha}`} finca={finca} lotes={lotesFinca} fecha={fecha} userId={session?.user.id ?? ''} />
      )}
    </div>
  )
}

interface ColumnaEdad {
  edad: EdadBarcadilla
  anioEmbolse: number
  semanaEmbolse: number
  color: ReturnType<typeof colorCintaDe>
}

type ViajeMostrado = BarcadillaViaje & { pendiente?: boolean }

function PanelBarcadilla({ finca, lotes, fecha, userId }: { finca: Finca; lotes: Lote[]; fecha: string; userId: string }) {
  const [vista, setVista] = useState<'registro' | 'cuadrillas'>('registro')
  const anio = getIsoYear(fecha)
  const semana = getIsoWeek(fecha)
  const loteIds = useMemo(() => lotes.map((l) => l.id), [lotes])
  const { viajes, loading, refetch } = useBarcadillaViajes(loteIds, fecha)
  const { pendientes, cargado: pendientesCargados, recargar: recargarPendientes } = useBarcadillaPendientes()
  const { cuadrilla, loading: loadingCuadrilla, refetch: refetchCuadrilla } = useBarcadillaCuadrilla(finca.nombre, fecha)
  const { pendientes: pendientesCuadrilla, cargado: pendientesCuadrillaCargados, recargar: recargarPendientesCuadrilla } =
    useBarcadillaCuadrillaPendientes()
  const { responsables, loading: loadingResponsable, refetch: refetchResponsable } = useBarcadillaResponsable(finca.nombre, fecha)
  const {
    pendientes: pendientesResponsable,
    cargado: pendientesResponsableCargados,
    recargar: recargarPendientesResponsable,
  } = useBarcadillaResponsablePendientes()

  const columnas: ColumnaEdad[] = useMemo(
    () =>
      EDADES_BARCADILLA.map((edad) => {
        const { anio: anioEmbolse, semana: semanaEmbolse } = semanaEmbolseDeEdad(anio, semana, edad)
        return { edad, anioEmbolse, semanaEmbolse, color: colorCintaDe(anioEmbolse, semanaEmbolse) }
      }),
    [anio, semana],
  )

  const viajesPendientesDeHoy = useMemo(
    () => pendientes.filter((p) => p.payload.viaje.fecha === fecha && loteIds.includes(p.payload.viaje.lote_id)),
    [pendientes, fecha, loteIds],
  )

  const viajesVisibles: ViajeMostrado[] = useMemo(() => {
    const porId = new Map<string, ViajeMostrado>()
    for (const v of viajes) porId.set(v.id, v)
    for (const p of viajesPendientesDeHoy)
      porId.set(p.payload.viaje.id, {
        ...p.payload.viaje,
        created_at: p.creadoEn,
        pendiente: true,
        recusados: p.payload.recusados.map(({ codigo, cantidad }) => ({ codigo, cantidad })),
      })
    return [...porId.values()].sort((a, b) => (a.hora ?? '99:99').localeCompare(b.hora ?? '99:99') || a.created_at.localeCompare(b.created_at))
  }, [viajes, viajesPendientesDeHoy])

  const cuadrillaPendienteDeHoy = useMemo(
    () => pendientesCuadrilla.filter((p) => p.payload.finca === finca.nombre && p.payload.fecha === fecha),
    [pendientesCuadrilla, finca.nombre, fecha],
  )

  type PersonaMostrada = BarcadillaCuadrilla & { pendiente?: boolean }
  const cuadrillaVisible: PersonaMostrada[] = useMemo(() => {
    const porId = new Map<string, PersonaMostrada>()
    for (const c of cuadrilla) porId.set(c.id, c)
    for (const p of cuadrillaPendienteDeHoy) porId.set(p.payload.id, { ...p.payload, created_at: p.creadoEn, pendiente: true })
    return [...porId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at))
  }, [cuadrilla, cuadrillaPendienteDeHoy])

  const garrucherosDisponibles = useMemo(
    () => [...new Set(cuadrillaVisible.filter((c) => c.rol === 'Garruchero').map((c) => c.nombre))],
    [cuadrillaVisible],
  )

  // Cuadrillas ya creadas hoy (1, 2, 3...) a partir de quién ya se agregó a
  // cada una, y el próximo número disponible para "+ Nueva cuadrilla".
  const numerosCuadrilla = useMemo(
    () => [...new Set(cuadrillaVisible.map((c) => c.numero_cuadrilla))].sort((a, b) => a - b),
    [cuadrillaVisible],
  )
  const siguienteNumeroCuadrilla = (numerosCuadrilla.at(-1) ?? 0) + 1

  // Responsable del registro (nombre + firma) por cuadrilla — uno por
  // número de cuadrilla, mezclando lo ya guardado con lo pendiente de
  // sincronizar (lo pendiente gana si existen ambos, por ser lo más nuevo).
  const responsablePendienteDeHoy = useMemo(
    () => pendientesResponsable.filter((p) => p.payload.finca === finca.nombre && p.payload.fecha === fecha),
    [pendientesResponsable, finca.nombre, fecha],
  )
  const responsablesVisibles = useMemo(() => {
    const porNumero = new Map<number, { nombre: string; firma: string; pendiente?: boolean }>()
    for (const r of responsables) porNumero.set(r.numero_cuadrilla, { nombre: r.nombre, firma: r.firma })
    for (const p of responsablePendienteDeHoy) porNumero.set(p.payload.numero_cuadrilla, { nombre: p.payload.nombre, firma: p.payload.firma, pendiente: true })
    return porNumero
  }, [responsables, responsablePendienteDeHoy])

  const loteDe = useMemo(() => new Map(lotes.map((l) => [l.id, l])), [lotes])

  const [mostrarCuadrilla, setMostrarCuadrilla] = useState(false)
  const [numeroCuadrillaSeleccionado, setNumeroCuadrillaSeleccionado] = useState(1)
  const [nombreCuadrilla, setNombreCuadrilla] = useState('')
  const [rolCuadrilla, setRolCuadrilla] = useState<RolCuadrilla>('Garruchero')
  const [guardandoCuadrilla, setGuardandoCuadrilla] = useState(false)
  const [errorCuadrilla, setErrorCuadrilla] = useState<string | null>(null)

  async function agregarPersonaCuadrilla() {
    const nombre = nombreCuadrilla.trim()
    if (!nombre) {
      setErrorCuadrilla('Escribe un nombre.')
      return
    }
    if (
      cuadrillaVisible.some(
        (c) => c.numero_cuadrilla === numeroCuadrillaSeleccionado && c.nombre.toLowerCase() === nombre.toLowerCase(),
      )
    ) {
      setErrorCuadrilla(`Esa persona ya está en la Cuadrilla ${numeroCuadrillaSeleccionado}.`)
      return
    }
    setErrorCuadrilla(null)
    setGuardandoCuadrilla(true)
    const payload: BarcadillaCuadrillaInput = {
      id: crypto.randomUUID(),
      user_id: userId,
      finca: finca.nombre,
      fecha,
      numero_cuadrilla: numeroCuadrillaSeleccionado,
      nombre,
      rol: rolCuadrilla,
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await agregarCuadrillaACola(payload)
    } else {
      try {
        await conLimite(enviarCuadrilla(payload), LIMITE_ENVIO_MS)
      } catch (err) {
        if (esErrorDeRed(err)) {
          await agregarCuadrillaACola(payload)
        } else {
          setErrorCuadrilla(err instanceof Error ? err.message : 'No se pudo guardar.')
          setGuardandoCuadrilla(false)
          return
        }
      }
    }
    await Promise.all([refetchCuadrilla(), recargarPendientesCuadrilla()])
    setNombreCuadrilla('')
    setGuardandoCuadrilla(false)
  }

  async function quitarPersonaCuadrilla(persona: PersonaMostrada) {
    if (!confirm(`¿Quitar a "${persona.nombre}" de la cuadrilla de hoy?`)) return
    if (persona.pendiente) {
      await descartarCuadrillaPendiente(persona.id)
      await recargarPendientesCuadrilla()
      return
    }
    try {
      await eliminarCuadrilla(persona.id)
      await refetchCuadrilla()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo quitar.')
    }
  }

  // Responsable del registro de la cuadrilla seleccionada: nombre + firma a
  // mano, para que salga en el PDF en vez del renglón en blanco.
  const [nombreResponsable, setNombreResponsable] = useState('')
  const [editandoResponsable, setEditandoResponsable] = useState(false)
  const [guardandoResponsable, setGuardandoResponsable] = useState(false)
  const [errorResponsable, setErrorResponsable] = useState<string | null>(null)
  const firmaResponsableRef = useRef<FirmaCanvasRef>(null)

  // Al cambiar de cuadrilla se limpia el formulario — cada cuadrilla tiene su
  // propio responsable, no tiene sentido arrastrar el nombre/firma anterior.
  useEffect(() => {
    setNombreResponsable('')
    setEditandoResponsable(false)
    setErrorResponsable(null)
    firmaResponsableRef.current?.limpiar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numeroCuadrillaSeleccionado])

  async function guardarResponsable() {
    const nombre = nombreResponsable.trim()
    if (!nombre) {
      setErrorResponsable('Escribe el nombre de quien hace el registro.')
      return
    }
    const lienzo = firmaResponsableRef.current
    if (!lienzo || lienzo.estaVacia()) {
      setErrorResponsable('Falta la firma.')
      return
    }
    const elementoCanvas = lienzo.obtenerCanvas()
    if (!elementoCanvas) {
      setErrorResponsable('No se pudo leer la firma.')
      return
    }
    setErrorResponsable(null)
    setGuardandoResponsable(true)
    const payload: BarcadillaResponsableInput = {
      user_id: userId,
      finca: finca.nombre,
      fecha,
      numero_cuadrilla: numeroCuadrillaSeleccionado,
      nombre,
      firma: elementoCanvas.toDataURL('image/png'),
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await agregarResponsableACola(payload)
    } else {
      try {
        await conLimite(enviarResponsable(payload), LIMITE_ENVIO_MS)
      } catch (err) {
        if (esErrorDeRed(err)) {
          await agregarResponsableACola(payload)
        } else {
          setErrorResponsable(err instanceof Error ? err.message : 'No se pudo guardar.')
          setGuardandoResponsable(false)
          return
        }
      }
    }
    await Promise.all([refetchResponsable(), recargarPendientesResponsable()])
    setEditandoResponsable(false)
    setGuardandoResponsable(false)
  }

  const [loteSeleccionado, setLoteSeleccionado] = useState(lotes[0]?.id ?? '')
  const [horaH, setHoraH] = useState(() => horaActualComponentes().h)
  const [horaM, setHoraM] = useState(() => horaActualComponentes().m)
  const [horaAmPm, setHoraAmPm] = useState<'AM' | 'PM'>(() => horaActualComponentes().ampm)
  const hora = horaDesde12(horaH, horaM, horaAmPm)
  const [numeroCuadrillaViaje, setNumeroCuadrillaViaje] = useState<number | ''>('')
  const [garruchero, setGarruchero] = useState('')
  const vacio = { 7: '', 8: '', 9: '', 10: '', 11: '', 12: '' } as Record<EdadBarcadilla, string>
  const [valores, setValores] = useState<Record<EdadBarcadilla, string>>(vacio)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [codigoRecusado, setCodigoRecusado] = useState<string>(RAZONES_RECHAZO[0].codigo)
  const [cantidadRecusado, setCantidadRecusado] = useState('')
  const [recusadosForm, setRecusadosForm] = useState<BarcadillaRecusadoDetalle[]>([])

  function agregarRecusadoForm() {
    const cantidad = Math.round(Number(cantidadRecusado))
    if (!cantidad || cantidad <= 0) return
    setRecusadosForm((prev) => {
      const existente = prev.find((r) => r.codigo === codigoRecusado)
      if (existente) return prev.map((r) => (r.codigo === codigoRecusado ? { ...r, cantidad: r.cantidad + cantidad } : r))
      return [...prev, { codigo: codigoRecusado, cantidad }]
    })
    setCantidadRecusado('')
  }

  function quitarRecusadoForm(codigo: string) {
    setRecusadosForm((prev) => prev.filter((r) => r.codigo !== codigo))
  }

  // Si no hay ninguna cuadrilla seleccionada todavía (o la que estaba ya no
  // existe), se usa la primera disponible — y al cambiar de cuadrilla se
  // limpia el garruchero elegido, porque puede que ya no pertenezca a la
  // nueva.
  useEffect(() => {
    if (numerosCuadrilla.length === 0) {
      setNumeroCuadrillaViaje('')
      return
    }
    if (numeroCuadrillaViaje === '' || !numerosCuadrilla.includes(numeroCuadrillaViaje)) {
      setNumeroCuadrillaViaje(numerosCuadrilla[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numerosCuadrilla])

  const garrucherosDeLaCuadrilla = useMemo(
    () =>
      numeroCuadrillaViaje === ''
        ? garrucherosDisponibles
        : [...new Set(cuadrillaVisible.filter((c) => c.rol === 'Garruchero' && c.numero_cuadrilla === numeroCuadrillaViaje).map((c) => c.nombre))],
    [cuadrillaVisible, garrucherosDisponibles, numeroCuadrillaViaje],
  )

  function elegirCuadrillaViaje(valor: string) {
    setNumeroCuadrillaViaje(valor === '' ? '' : Number(valor))
    setGarruchero('')
  }

  async function agregarViaje() {
    if (!loteSeleccionado) {
      setError('Selecciona un lote.')
      return
    }
    const cantidades = EDADES_BARCADILLA.map((edad) => Number(valores[edad]) || 0)
    if (cantidades.every((c) => c === 0)) {
      setError('Registra al menos un racimo en alguna edad.')
      return
    }
    if (cantidades.some((c) => c < 0)) {
      setError('Cantidad inválida.')
      return
    }

    setError(null)
    setGuardando(true)
    const viajeId = crypto.randomUUID()
    const viaje: BarcadillaViajeInput = {
      id: viajeId,
      lote_id: loteSeleccionado,
      user_id: userId,
      fecha,
      anio,
      semana,
      hora: hora || null,
      numero_cuadrilla: numeroCuadrillaViaje === '' ? null : numeroCuadrillaViaje,
      garruchero: garruchero.trim() || null,
      racimos_edad_7: Number(valores[7]) || 0,
      racimos_edad_8: Number(valores[8]) || 0,
      racimos_edad_9: Number(valores[9]) || 0,
      racimos_edad_10: Number(valores[10]) || 0,
      racimos_edad_11: Number(valores[11]) || 0,
      racimos_edad_12: Number(valores[12]) || 0,
    }
    const payload: BarcadillaViajeConRecusados = {
      viaje,
      recusados: recusadosForm.map((r) => ({ id: crypto.randomUUID(), viaje_id: viajeId, codigo: r.codigo, cantidad: r.cantidad })),
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await agregarViajeACola(payload)
    } else {
      try {
        await conLimite(enviarViaje(payload), LIMITE_ENVIO_MS)
      } catch (err) {
        if (esErrorDeRed(err)) {
          await agregarViajeACola(payload)
        } else {
          setError(err instanceof Error ? err.message : 'No se pudo guardar el viaje.')
          setGuardando(false)
          return
        }
      }
    }

    await Promise.all([refetch(), recargarPendientes()])
    setGarruchero('')
    const actual = horaActualComponentes()
    setHoraH(actual.h)
    setHoraM(actual.m)
    setHoraAmPm(actual.ampm)
    setValores(vacio)
    setRecusadosForm([])
    setGuardando(false)
  }

  async function quitarViaje(viaje: ViajeMostrado) {
    if (!confirm('¿Quitar este viaje?')) return
    if (viaje.pendiente) {
      await descartarViajePendiente(viaje.id)
      await recargarPendientes()
      return
    }
    try {
      await eliminarViaje(viaje.id)
      await refetch()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo quitar el viaje.')
    }
  }

  const consolidado = useMemo(() => {
    const porLote = new Map<string, number[]>()
    for (const v of viajesVisibles) {
      const actual = porLote.get(v.lote_id) ?? EDADES_BARCADILLA.map(() => 0)
      EDADES_BARCADILLA.forEach((edad, i) => {
        actual[i] += v[`racimos_edad_${edad}` as const]
      })
      porLote.set(v.lote_id, actual)
    }
    return lotes
      .filter((l) => porLote.has(l.id))
      .map((l) => {
        const valoresPorEdad = porLote.get(l.id)!
        return { lote: l.nombre, valoresPorEdad, total: valoresPorEdad.reduce((s, x) => s + x, 0) }
      })
  }, [viajesVisibles, lotes])

  const totalesPorEdad = EDADES_BARCADILLA.map((_, i) => consolidado.reduce((s, f) => s + f.valoresPorEdad[i], 0))
  const totalGeneral = totalesPorEdad.reduce((s, x) => s + x, 0)

  function recusadosDeViaje(v: ViajeMostrado): number {
    return (v.recusados ?? []).reduce((s, r) => s + r.cantidad, 0)
  }

  function detalleRecusadosDeViaje(v: ViajeMostrado): string {
    return (v.recusados ?? []).map((r) => `${r.codigo}: ${r.cantidad}`).join(', ')
  }

  // Solo los códigos de defecto que realmente aparecieron hoy (de los 18 del
  // catálogo), en el mismo orden del catálogo.
  const codigosRecusadosDelDia = useMemo(() => {
    const presentes = new Set<string>()
    for (const v of viajesVisibles) for (const r of v.recusados ?? []) if (r.cantidad > 0) presentes.add(r.codigo)
    return RAZONES_RECHAZO.filter((r) => presentes.has(r.codigo))
  }, [viajesVisibles])

  const consolidadoRecusados = useMemo(() => {
    const porLote = new Map<string, Map<string, number>>()
    for (const v of viajesVisibles) {
      if (!v.recusados || v.recusados.length === 0) continue
      const actual = porLote.get(v.lote_id) ?? new Map<string, number>()
      for (const r of v.recusados) actual.set(r.codigo, (actual.get(r.codigo) ?? 0) + r.cantidad)
      porLote.set(v.lote_id, actual)
    }
    return lotes
      .filter((l) => porLote.has(l.id))
      .map((l) => {
        const porCodigo = porLote.get(l.id)!
        const valoresPorCodigo = codigosRecusadosDelDia.map((c) => porCodigo.get(c.codigo) ?? 0)
        return { lote: l.nombre, valoresPorCodigo, total: valoresPorCodigo.reduce((s, x) => s + x, 0) }
      })
  }, [viajesVisibles, lotes, codigosRecusadosDelDia])

  const totalesPorCodigoRecusado = codigosRecusadosDelDia.map((_, i) => consolidadoRecusados.reduce((s, f) => s + f.valoresPorCodigo[i], 0))
  const totalGeneralRecusados = totalesPorCodigoRecusado.reduce((s, x) => s + x, 0)

  // Un grupo por cuadrilla (más "Sin cuadrilla asignada" si aplica) — para el
  // PDF, que replica el formato en papel: una hoja por cuadrilla.
  const gruposPorCuadrilla = useMemo(() => {
    const porNumero = new Map<number | null, ViajeMostrado[]>()
    for (const v of viajesVisibles) {
      const arr = porNumero.get(v.numero_cuadrilla) ?? []
      arr.push(v)
      porNumero.set(v.numero_cuadrilla, arr)
    }
    const numeros = [...porNumero.keys()].filter((n): n is number => n !== null).sort((a, b) => a - b)
    const claves: (number | null)[] = [...numeros, ...(porNumero.has(null) ? [null] : [])]
    return claves.map((n) => {
      const viajesGrupo = porNumero.get(n)!
      const viajesExport: FilaViajeExport[] = viajesGrupo.map((v, i) => ({
        viaje: i + 1,
        hora: formatoHora12(v.hora),
        lote: loteDe.get(v.lote_id)?.nombre ?? '—',
        garruchero: v.garruchero || '—',
        valoresPorEdad: EDADES_BARCADILLA.map((edad) => v[`racimos_edad_${edad}` as const]),
        total: EDADES_BARCADILLA.reduce((s, edad) => s + v[`racimos_edad_${edad}` as const], 0),
        recusados: recusadosDeViaje(v),
        detalleRecusados: detalleRecusadosDeViaje(v),
      }))
      const responsable = n === null ? undefined : responsablesVisibles.get(n)
      return {
        etiqueta: n === null ? 'Sin cuadrilla asignada' : `Cuadrilla ${n}`,
        viajes: viajesExport,
        totalesPorEdad: EDADES_BARCADILLA.map((_, i) => viajesExport.reduce((s, f) => s + f.valoresPorEdad[i], 0)),
        totalGeneral: viajesExport.reduce((s, f) => s + f.total, 0),
        totalRecusados: viajesExport.reduce((s, f) => s + f.recusados, 0),
        responsable: responsable ? { nombre: responsable.nombre, firma: responsable.firma } : undefined,
      }
    })
  }, [viajesVisibles, loteDe, responsablesVisibles])

  // Racimos y viajes que lleva cada cuadrilla hoy — los viajes sin cuadrilla
  // asignada (días sin cuadrillas armadas, o de antes de este cambio) se
  // agrupan aparte, no se pierden.
  const porCuadrilla = useMemo(() => {
    const mapa = new Map<number | null, { viajes: number; racimos: number }>()
    for (const v of viajesVisibles) {
      const total = EDADES_BARCADILLA.reduce((s, edad) => s + v[`racimos_edad_${edad}` as const], 0)
      const actual = mapa.get(v.numero_cuadrilla) ?? { viajes: 0, racimos: 0 }
      actual.viajes += 1
      actual.racimos += total
      mapa.set(v.numero_cuadrilla, actual)
    }
    const numeros = [...mapa.keys()].filter((n): n is number => n !== null).sort((a, b) => a - b)
    const filas = numeros.map((n) => ({ etiqueta: `Cuadrilla ${n}`, ...mapa.get(n)! }))
    const sinCuadrilla = mapa.get(null)
    if (sinCuadrilla) filas.push({ etiqueta: 'Sin cuadrilla asignada', ...sinCuadrilla })
    return filas
  }, [viajesVisibles])
  const totalViajesCuadrillas = porCuadrilla.reduce((s, f) => s + f.viajes, 0)
  const totalRacimosCuadrillas = porCuadrilla.reduce((s, f) => s + f.racimos, 0)

  const [exportandoExcel, setExportandoExcel] = useState(false)
  const [exportandoPdf, setExportandoPdf] = useState(false)
  const [errorExportar, setErrorExportar] = useState<string | null>(null)

  // Mismos datos para Excel y PDF — "al final del día" (hora de cada viaje,
  // garruchero, racimos por lote y edad), igual al formato en papel.
  function datosParaExportar() {
    const columnasExport: ColumnaEdadExport[] = columnas.map((c) => ({ edad: c.edad, color: c.color }))
    const viajesExport: FilaViajeExport[] = viajesVisibles.map((v, i) => ({
      viaje: i + 1,
      hora: formatoHora12(v.hora),
      lote: loteDe.get(v.lote_id)?.nombre ?? '—',
      garruchero: v.garruchero || '—',
      valoresPorEdad: EDADES_BARCADILLA.map((edad) => v[`racimos_edad_${edad}` as const]),
      total: EDADES_BARCADILLA.reduce((s, edad) => s + v[`racimos_edad_${edad}` as const], 0),
      recusados: recusadosDeViaje(v),
      detalleRecusados: detalleRecusadosDeViaje(v),
    }))
    const consolidadoExport: FilaConsolidadoLoteExport[] = consolidado.map((f) => ({
      lote: f.lote,
      valoresPorEdad: f.valoresPorEdad,
      total: f.total,
    }))
    const codigosRecusadosExport: ColumnaRecusadoExport[] = codigosRecusadosDelDia.map((c) => ({
      codigo: c.codigo,
      descripcion: c.descripcion,
    }))
    const consolidadoRecusadosExport: FilaConsolidadoRecusadoExport[] = consolidadoRecusados.map((f) => ({
      lote: f.lote,
      valoresPorCodigo: f.valoresPorCodigo,
      total: f.total,
    }))
    return {
      finca: finca.nombre,
      fecha,
      semana,
      anio,
      columnas: columnasExport,
      viajes: viajesExport,
      consolidado: consolidadoExport,
      totalesPorEdad,
      totalGeneral,
      codigosRecusados: codigosRecusadosExport,
      consolidadoRecusados: consolidadoRecusadosExport,
      totalesPorCodigoRecusado,
      totalGeneralRecusados,
      gruposPorCuadrilla,
    }
  }

  async function exportarExcel() {
    setErrorExportar(null)
    setExportandoExcel(true)
    try {
      const nombreArchivo = `barcadilla_${finca.nombre}_${fecha}.xlsx`.replace(/\s+/g, '_')
      await exportBarcadillaToExcel(datosParaExportar(), nombreArchivo)
    } catch (err) {
      setErrorExportar(err instanceof Error ? err.message : 'No se pudo exportar el Excel.')
    } finally {
      setExportandoExcel(false)
    }
  }

  function exportarPdf() {
    setErrorExportar(null)
    setExportandoPdf(true)
    try {
      const nombreArchivo = `barcadilla_${finca.nombre}_${fecha}.pdf`.replace(/\s+/g, '_')
      exportBarcadillaToPdf(datosParaExportar(), nombreArchivo)
    } catch (err) {
      setErrorExportar(err instanceof Error ? err.message : 'No se pudo generar el PDF.')
    } finally {
      setExportandoPdf(false)
    }
  }

  if (
    loading ||
    !pendientesCargados ||
    loadingCuadrilla ||
    !pendientesCuadrillaCargados ||
    loadingResponsable ||
    !pendientesResponsableCargados
  ) {
    return <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
  }

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-banex-800">
        {finca.nombre} · {fecha} · Semana {semana}/{anio}
      </h2>

      <div className="mb-6 flex gap-1 border-b border-gray-200">
        <TabButton active={vista === 'registro'} onClick={() => setVista('registro')}>
          Registro
        </TabButton>
        <TabButton active={vista === 'cuadrillas'} onClick={() => setVista('cuadrillas')}>
          Por cuadrilla
        </TabButton>
      </div>

      {vista === 'cuadrillas' ? (
        <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
          <table className="w-full min-w-[420px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-center text-gray-600">
                <th className="px-3 py-2 text-left font-medium">Cuadrilla</th>
                <th className="px-2 py-2 font-medium">Viajes</th>
                <th className="px-2 py-2 font-semibold text-banex-800">Racimos</th>
              </tr>
            </thead>
            <tbody>
              {porCuadrilla.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-6 text-center text-sm text-gray-500">
                    Todavía no hay viajes registrados para esta fecha.
                  </td>
                </tr>
              ) : (
                porCuadrilla.map((f) => (
                  <tr key={f.etiqueta} className="border-b border-gray-100 text-center">
                    <td className="px-3 py-1.5 text-left font-medium text-gray-900">{f.etiqueta}</td>
                    <td className="px-2 py-1.5">{f.viajes.toLocaleString('es')}</td>
                    <td className="px-2 py-1.5 font-semibold text-banex-800">{f.racimos.toLocaleString('es')}</td>
                  </tr>
                ))
              )}
            </tbody>
            {porCuadrilla.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-banex-100 bg-banex-50/50 text-center font-semibold text-banex-800">
                  <td className="px-3 py-1.5 text-left">TOTALES</td>
                  <td className="px-2 py-1.5">{totalViajesCuadrillas.toLocaleString('es')}</td>
                  <td className="px-2 py-1.5">{totalRacimosCuadrillas.toLocaleString('es')}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      ) : (
        <>

      <div className="mb-8 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-700">
            Cuadrillas de hoy
            {numerosCuadrilla.length > 0 ? ` (${numerosCuadrilla.length} cuadrilla${numerosCuadrilla.length > 1 ? 's' : ''}, ${cuadrillaVisible.length} persona${cuadrillaVisible.length > 1 ? 's' : ''})` : ''}
          </h3>
          <button
            onClick={() => setMostrarCuadrilla((v) => !v)}
            className="rounded-lg border border-banex-200 bg-white px-4 py-2 text-sm font-semibold text-banex-700 shadow-sm transition-colors hover:bg-banex-50"
          >
            {mostrarCuadrilla ? 'Ocultar' : 'AGREGAR CUADRILLA'}
          </button>
        </div>

        {mostrarCuadrilla && (
          <div className="mt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block text-gray-600">Cuadrilla</span>
                <select
                  value={numeroCuadrillaSeleccionado}
                  onChange={(e) => setNumeroCuadrillaSeleccionado(Number(e.target.value))}
                  className={inputClase}
                >
                  {numerosCuadrilla.map((n) => (
                    <option key={n} value={n}>
                      Cuadrilla {n}
                    </option>
                  ))}
                  <option value={siguienteNumeroCuadrilla}>+ Nueva cuadrilla ({siguienteNumeroCuadrilla})</option>
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-gray-600">Nombre</span>
                <input
                  type="text"
                  value={nombreCuadrilla}
                  onChange={(e) => setNombreCuadrilla(e.target.value)}
                  placeholder="Nombre de la persona"
                  className={inputClase}
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block text-gray-600">Rol</span>
                <select value={rolCuadrilla} onChange={(e) => setRolCuadrilla(e.target.value as RolCuadrilla)} className={inputClase}>
                  {ROLES_CUADRILLA.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <button
                onClick={agregarPersonaCuadrilla}
                disabled={guardandoCuadrilla}
                className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
              >
                {guardandoCuadrilla ? 'Guardando...' : 'Agregar a la cuadrilla'}
              </button>
            </div>
            {errorCuadrilla && <p className="mt-2 text-sm text-red-600">{errorCuadrilla}</p>}

            <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50/60 p-3">
              <p className="mb-2 text-sm font-medium text-gray-600">Responsable del registro — Cuadrilla {numeroCuadrillaSeleccionado}</p>
              {responsablesVisibles.has(numeroCuadrillaSeleccionado) && !editandoResponsable ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-gray-700">
                    ✅ {responsablesVisibles.get(numeroCuadrillaSeleccionado)!.nombre}
                    {responsablesVisibles.get(numeroCuadrillaSeleccionado)!.pendiente && (
                      <span className="ml-1 text-[10px] text-amber-600" title="Pendiente de sincronizar">
                        ⏳
                      </span>
                    )}
                  </span>
                  <button
                    onClick={() => {
                      setNombreResponsable(responsablesVisibles.get(numeroCuadrillaSeleccionado)!.nombre)
                      setEditandoResponsable(true)
                    }}
                    className="text-xs font-medium text-banex-700 hover:underline"
                  >
                    Cambiar
                  </button>
                </div>
              ) : (
                <>
                  <label className="mb-2 block text-sm">
                    <span className="mb-1 block text-gray-600">Nombre</span>
                    <input
                      type="text"
                      value={nombreResponsable}
                      onChange={(e) => setNombreResponsable(e.target.value)}
                      placeholder="Nombre de quien registra los viajes"
                      className={`${inputClase} max-w-sm`}
                    />
                  </label>
                  <div className="max-w-sm">
                    <FirmaCanvas etiqueta="Firma de quien registra" ref={firmaResponsableRef} />
                  </div>
                  {errorResponsable && <p className="mt-2 text-sm text-red-600">{errorResponsable}</p>}
                  <button
                    onClick={guardarResponsable}
                    disabled={guardandoResponsable}
                    className="mt-3 rounded-lg bg-banex-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
                  >
                    {guardandoResponsable ? 'Guardando...' : 'Guardar responsable'}
                  </button>
                </>
              )}
            </div>

            {numerosCuadrilla.length > 0 && (
              <div className="mt-4 space-y-3">
                {numerosCuadrilla.map((numero) => (
                  <div key={numero}>
                    <p className="mb-1 text-xs font-semibold tracking-wide text-gray-500 uppercase">Cuadrilla {numero}</p>
                    <div className="flex flex-wrap gap-2">
                      {cuadrillaVisible
                        .filter((p) => p.numero_cuadrilla === numero)
                        .map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-700"
                          >
                            {p.nombre} <span className="text-gray-400">· {p.rol}</span>
                            <button onClick={() => quitarPersonaCuadrilla(p)} className="text-gray-300 hover:text-red-600" title="Quitar">
                              ✕
                            </button>
                            {p.pendiente && (
                              <span className="text-[10px] text-amber-600" title="Pendiente de sincronizar">
                                ⏳
                              </span>
                            )}
                          </span>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mb-8 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <h3 className="mb-3 text-sm font-semibold text-gray-700">Agregar viaje</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Hora</span>
            <div className="flex gap-1">
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                placeholder="HH"
                value={horaH}
                onChange={(e) => setHoraH(e.target.value.replace(/\D/g, '').slice(0, 2))}
                onBlur={(e) => setHoraH(normalizarHora12(e.target.value))}
                className={`${inputClase} w-12 text-center`}
              />
              <span className="flex items-center text-gray-400">:</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                placeholder="MM"
                value={horaM}
                onChange={(e) => setHoraM(e.target.value.replace(/\D/g, '').slice(0, 2))}
                onBlur={(e) => setHoraM(normalizarMinutos(e.target.value))}
                className={`${inputClase} w-12 text-center`}
              />
              <select
                value={horaAmPm}
                onChange={(e) => setHoraAmPm(e.target.value as 'AM' | 'PM')}
                className={`${inputClase} w-20`}
              >
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </div>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-gray-600">Lote</span>
            <select value={loteSeleccionado} onChange={(e) => setLoteSeleccionado(e.target.value)} className={inputClase}>
              {lotes.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nombre}
                </option>
              ))}
            </select>
          </label>
          {numerosCuadrilla.length > 0 && (
            <label className="text-sm">
              <span className="mb-1 block text-gray-600">Cuadrilla</span>
              <select value={numeroCuadrillaViaje} onChange={(e) => elegirCuadrillaViaje(e.target.value)} className={inputClase}>
                {numerosCuadrilla.map((n) => (
                  <option key={n} value={n}>
                    Cuadrilla {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm sm:col-span-1 lg:col-span-2">
            <span className="mb-1 block text-gray-600">Garruchero</span>
            {garrucherosDeLaCuadrilla.length > 0 ? (
              <select value={garruchero} onChange={(e) => setGarruchero(e.target.value)} className={inputClase}>
                <option value="">Selecciona...</option>
                {garrucherosDeLaCuadrilla.map((nombre) => (
                  <option key={nombre} value={nombre}>
                    {nombre}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={garruchero}
                onChange={(e) => setGarruchero(e.target.value)}
                placeholder='Nombre (o agrega la "Cuadrilla de hoy" arriba para elegir de una lista)'
                className={inputClase}
              />
            )}
          </label>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {columnas.map((c) => {
            const estilo = ESTILO_CINTA[c.color]
            return (
              <label key={c.edad} className="text-sm">
                <span className="mb-1 flex items-center justify-center gap-1">
                  <span>Edad {c.edad}</span>
                  <span
                    className="inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: estilo.bg, color: estilo.texto }}
                  >
                    {c.color.charAt(0) + c.color.slice(1).toLowerCase()}
                  </span>
                </span>
                <input
                  type="number"
                  min={0}
                  value={valores[c.edad]}
                  onChange={(e) => setValores((prev) => ({ ...prev, [c.edad]: e.target.value }))}
                  className={`${inputClase} text-center`}
                />
              </label>
            )
          })}
        </div>

        <div className="mt-4 rounded-lg border border-gray-100 bg-gray-50/60 p-3">
          <span className="mb-2 block text-sm font-medium text-gray-600">Racimos recusados (opcional)</span>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">
              <span className="mb-1 block text-gray-600">Defecto</span>
              <select value={codigoRecusado} onChange={(e) => setCodigoRecusado(e.target.value)} className={`${inputClase} min-w-[220px]`}>
                {RAZONES_RECHAZO.map((r) => (
                  <option key={r.codigo} value={r.codigo}>
                    ({r.codigo}) {r.descripcion}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-gray-600">Cantidad</span>
              <input
                type="number"
                min={0}
                value={cantidadRecusado}
                onChange={(e) => setCantidadRecusado(e.target.value)}
                className={`${inputClase} w-24 text-center`}
              />
            </label>
            <button
              type="button"
              onClick={agregarRecusadoForm}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
            >
              + Agregar
            </button>
          </div>
          {recusadosForm.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {recusadosForm.map((r) => (
                <span
                  key={r.codigo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-700"
                >
                  {r.codigo} × {r.cantidad}
                  <button onClick={() => quitarRecusadoForm(r.codigo)} className="text-red-400 hover:text-red-700" title="Quitar">
                    ✕
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <button
          onClick={agregarViaje}
          disabled={guardando}
          className="mt-4 rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
        >
          {guardando ? 'Guardando...' : 'Agregar viaje'}
        </button>
      </div>

      <div className="mb-8 overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <table className="w-full min-w-[800px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-center text-gray-600">
              <th className="px-2 py-2 text-left font-medium">Viaje</th>
              <th className="px-2 py-2 font-medium">Hora</th>
              <th className="px-2 py-2 text-left font-medium">Lote</th>
              <th className="px-2 py-2 text-left font-medium">Garruchero</th>
              {columnas.map((c) => (
                <th key={c.edad} className="px-2 py-2 font-medium">
                  Edad {c.edad}
                </th>
              ))}
              <th className="px-2 py-2 font-semibold text-banex-800">Total</th>
              <th className="px-2 py-2 font-medium text-red-700">Recusados</th>
              <th className="px-2 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {viajesVisibles.length === 0 ? (
              <tr>
                <td colSpan={EDADES_BARCADILLA.length + 6} className="py-6 text-center text-sm text-gray-500">
                  Todavía no hay viajes registrados para esta fecha.
                </td>
              </tr>
            ) : (
              viajesVisibles.map((v, i) => {
                const total = EDADES_BARCADILLA.reduce((s, edad) => s + v[`racimos_edad_${edad}` as const], 0)
                const totalRecusados = recusadosDeViaje(v)
                const tituloRecusados = detalleRecusadosDeViaje(v)
                return (
                  <tr key={v.id} className="border-b border-gray-100 text-center">
                    <td className="px-2 py-1.5 text-left text-gray-500">{i + 1}</td>
                    <td className="px-2 py-1.5">{formatoHora12(v.hora)}</td>
                    <td className="px-2 py-1.5 text-left font-medium text-gray-900">{loteDe.get(v.lote_id)?.nombre ?? '—'}</td>
                    <td className="px-2 py-1.5 text-left">{v.garruchero || '—'}</td>
                    {EDADES_BARCADILLA.map((edad) => (
                      <td key={edad} className="px-2 py-1.5">
                        {v[`racimos_edad_${edad}` as const] || ''}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 font-semibold text-banex-800">{total.toLocaleString('es')}</td>
                    <td className="px-2 py-1.5 text-red-700" title={tituloRecusados || undefined}>
                      {totalRecusados > 0 ? totalRecusados.toLocaleString('es') : ''}
                    </td>
                    <td className="px-2 py-1.5">
                      <button onClick={() => quitarViaje(v)} className="text-gray-300 hover:text-red-600" title="Quitar viaje">
                        ✕
                      </button>
                      {v.pendiente && (
                        <span className="ml-1 text-[10px] text-amber-600" title="Pendiente de sincronizar">
                          ⏳
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <h3 className="px-4 pt-3 text-sm font-semibold text-gray-700">Consolidado del día — lote por edad</h3>
        <table className="w-full min-w-[700px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-center text-gray-600">
              <th className="px-3 py-2 text-left font-medium">Lote</th>
              {columnas.map((c) => (
                <th key={c.edad} className="px-2 py-2 font-medium">
                  Edad {c.edad}
                </th>
              ))}
              <th className="px-2 py-2 font-semibold text-banex-800">Total</th>
            </tr>
          </thead>
          <tbody>
            {consolidado.length === 0 ? (
              <tr>
                <td colSpan={EDADES_BARCADILLA.length + 2} className="py-6 text-center text-sm text-gray-500">
                  Sin movimientos todavía.
                </td>
              </tr>
            ) : (
              consolidado.map((f) => (
                <tr key={f.lote} className="border-b border-gray-100 text-center">
                  <td className="px-3 py-1.5 text-left font-medium text-gray-900">{f.lote}</td>
                  {f.valoresPorEdad.map((v, i) => (
                    <td key={i} className="px-2 py-1.5">
                      {v || ''}
                    </td>
                  ))}
                  <td className="px-2 py-1.5 font-semibold text-banex-800">{f.total.toLocaleString('es')}</td>
                </tr>
              ))
            )}
          </tbody>
          {consolidado.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-banex-100 bg-banex-50/50 text-center font-semibold text-banex-800">
                <td className="px-3 py-1.5 text-left">TOTALES</td>
                {totalesPorEdad.map((v, i) => (
                  <td key={i} className="px-2 py-1.5">
                    {v.toLocaleString('es')}
                  </td>
                ))}
                <td className="px-2 py-1.5">{totalGeneral.toLocaleString('es')}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <div className="mt-6 overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <h3 className="px-4 pt-3 text-sm font-semibold text-gray-700">Racimos recusados del día — lote por defecto</h3>
        {codigosRecusadosDelDia.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">Sin racimos recusados registrados hoy.</p>
        ) : (
          <table className="w-full min-w-[700px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-center text-gray-600">
                <th className="px-3 py-2 text-left font-medium">Lote</th>
                {codigosRecusadosDelDia.map((c) => (
                  <th key={c.codigo} className="px-2 py-2 font-medium" title={c.descripcion}>
                    {c.codigo}
                  </th>
                ))}
                <th className="px-2 py-2 font-semibold text-red-700">Total</th>
              </tr>
            </thead>
            <tbody>
              {consolidadoRecusados.map((f) => (
                <tr key={f.lote} className="border-b border-gray-100 text-center">
                  <td className="px-3 py-1.5 text-left font-medium text-gray-900">{f.lote}</td>
                  {f.valoresPorCodigo.map((v, i) => (
                    <td key={i} className="px-2 py-1.5">
                      {v || ''}
                    </td>
                  ))}
                  <td className="px-2 py-1.5 font-semibold text-red-700">{f.total.toLocaleString('es')}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-red-100 bg-red-50/50 text-center font-semibold text-red-700">
                <td className="px-3 py-1.5 text-left">TOTALES</td>
                {totalesPorCodigoRecusado.map((v, i) => (
                  <td key={i} className="px-2 py-1.5">
                    {v.toLocaleString('es')}
                  </td>
                ))}
                <td className="px-2 py-1.5">{totalGeneralRecusados.toLocaleString('es')}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={exportarExcel}
          disabled={exportandoExcel || viajesVisibles.length === 0}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700 disabled:opacity-50"
        >
          {exportandoExcel ? 'Generando Excel...' : 'Exportar a Excel'}
        </button>
        <button
          onClick={exportarPdf}
          disabled={exportandoPdf || viajesVisibles.length === 0}
          className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700 disabled:opacity-50"
        >
          {exportandoPdf ? 'Generando PDF...' : 'Generar PDF'}
        </button>
      </div>
      {errorExportar && <p className="mt-2 text-sm text-red-600">{errorExportar}</p>}
        </>
      )}
    </div>
  )
}
