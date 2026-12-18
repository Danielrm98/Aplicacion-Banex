import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { getIsoWeek } from '../lib/isoWeek'
import { diaSemana } from '../lib/diaSemana'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { useReferencias } from '../lib/useReferencias'
import { useFincas } from '../lib/useFincas'
import { useProducciones } from '../lib/useProducciones'
import { usePerfil } from '../lib/usePerfil'
import { useAuth } from '../lib/AuthContext'
import { leerBorrador, guardarBorrador } from '../lib/borradorRegistro'
import { agregarACola, enviarRegistroPendiente, esErrorDeRed, hayRegistroPendiente, LIMITE_ENVIO_MS } from '../lib/colaRegistros'
import { EVENTO_COLA_CAMBIO } from '../lib/bdOffline'
import { conLimite } from '../lib/promesaConLimite'
import SectionHeading from './SectionHeading'
import type { RegistroResumenCompartir } from '../lib/shareSummary'
import {
  CAJA_20KG_KG,
  CANASTILLA_KG,
  SEMANAS_RACIMO,
  TIPOS_TRANSPORTE,
  type ProduccionHeaderInput,
} from '../types/produccion'
import { normalizarReferencia } from '../lib/normalizarReferencia'

// GOLONDRINA NUEVA, GOLONDRINA VIEJA y LAS DELICIAS se unificaron en sus
// fincas de destino a partir de la semana 42/2026 (lunes 2026-10-12): ya no
// se puede registrar producción nueva ahí desde esa fecha en adelante, pero
// lo ya registrado (semana 41 y anteriores) se conserva tal cual para poder
// revisarlo por separado.
export const FINCAS_UNIFICADAS: Record<string, { destino: string; fechaCorte: string }> = {
  'GOLONDRINA NUEVA': { destino: 'LAS GOLONDRINAS', fechaCorte: '2026-10-12' },
  'GOLONDRINA VIEJA': { destino: 'LAS GOLONDRINAS', fechaCorte: '2026-10-12' },
  'LAS DELICIAS': { destino: 'FLORIDA', fechaCorte: '2026-10-12' },
}

function campoRacimo(semana: (typeof SEMANAS_RACIMO)[number]) {
  return `racimos_semana_${semana}` as const
}

function campoGrado(semana: (typeof SEMANAS_RACIMO)[number]) {
  return `grado_semana_${semana}` as const
}

interface ItemDraft {
  key: number
  referencia: string
  cantidad_cajas: number
}

interface TransporteDraft {
  key: number
  tipo: string
  hora_llegada: string
  hora_salida: string
  placa: string
  sello: string
  numero_contenedor: string
}

const initialFecha = fechaLocalHoy()

const emptyHeader: ProduccionHeaderInput = {
  fecha: initialFecha,
  hora_finalizacion: null,
  semana: getIsoWeek(initialFecha),
  finca: '',
  area_recorrida: null,
  racimos_semana_7: 0,
  racimos_semana_8: 0,
  racimos_semana_9: 0,
  racimos_semana_10: 0,
  racimos_semana_11: 0,
  racimos_semana_12: 0,
  grado_semana_7: null,
  grado_semana_8: null,
  grado_semana_9: null,
  grado_semana_10: null,
  grado_semana_11: null,
  grado_semana_12: null,
  racimos_recusados: 0,
  promedio_manos: null,
  canastillas: 0,
  fruta_no_vendida: 0,
  notas: '',
}

let itemKeySeq = 0
function emptyItem(): ItemDraft {
  return {
    key: itemKeySeq++,
    referencia: '',
    cantidad_cajas: 0,
  }
}

let transporteKeySeq = 0
function emptyTransporte(): TransporteDraft {
  return {
    key: transporteKeySeq++,
    tipo: '',
    hora_llegada: '',
    hora_salida: '',
    placa: '',
    sello: '',
    numero_contenedor: '',
  }
}

export default function ProductionForm({
  finca,
  onSaved,
}: {
  finca: string
  onSaved: (resumen: RegistroResumenCompartir, pendienteSync: boolean) => void
}) {
  const { referencias, loading: loadingReferencias, error: referenciasError } = useReferencias()
  const { fincas } = useFincas()
  const { perfil } = usePerfil()
  const { session } = useAuth()
  const esAdmin = perfil?.rol === 'admin'
  const [header, setHeader] = useState<ProduccionHeaderInput>(() => {
    const fecha = fechaLocalHoy()
    const borrador = leerBorrador(finca)
    // El borrador solo se restaura si es del mismo día: existe para no
    // perder lo escrito si el navegador recarga la página a medio llenar
    // (ver borradorRegistro.ts), no para seguir arrastrando los datos de
    // ayer — si no, el formulario aparecía lleno de lo de un día anterior
    // y el operario tenía que borrarlo a mano antes de poder registrar hoy.
    if (borrador && borrador.header.fecha === fecha) return { ...borrador.header, finca, fecha, semana: getIsoWeek(fecha) }
    return { ...emptyHeader, finca, fecha, semana: getIsoWeek(fecha) }
  })
  const [items, setItems] = useState<ItemDraft[]>(() => {
    const borrador = leerBorrador(finca)
    if (borrador && borrador.header.fecha === fechaLocalHoy() && borrador.items.length > 0) {
      return borrador.items.map((it) => ({ ...it, key: itemKeySeq++ }))
    }
    return [emptyItem()]
  })
  const [transportes, setTransportes] = useState<TransporteDraft[]>(() => {
    const borrador = leerBorrador(finca)
    if (borrador && borrador.header.fecha === fechaLocalHoy()) {
      return borrador.transportes.map((t) => ({ ...t, numero_contenedor: t.numero_contenedor ?? '', key: transporteKeySeq++ }))
    }
    return []
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // El operario digita kilos; `header.canastillas`/`header.fruta_no_vendida`
  // (lo que de verdad se guarda, en canastillas de 19 kg) se calcula solo a
  // partir de eso. El texto se guarda aparte (no se deriva de vuelta
  // multiplicando canastillas × 19) para no mostrar ruido de punto flotante
  // mientras el operario escribe.
  const [kilosCanastillasTexto, setKilosCanastillasTexto] = useState<string>(() =>
    header.canastillas ? String(Math.round(header.canastillas * CANASTILLA_KG * 100) / 100) : '',
  )
  const [kilosFrutaNoVendidaTexto, setKilosFrutaNoVendidaTexto] = useState<string>(() =>
    header.fruta_no_vendida ? String(Math.round(header.fruta_no_vendida * CANASTILLA_KG * 100) / 100) : '',
  )

  const { registros: registrosSemana, refetch: refetchSemana } = useProducciones({
    semana: header.semana,
    finca: header.finca,
  })

  // Ya existe un registro guardado para esta finca en esta fecha: los
  // operadores deben editarlo en Historial en vez de crear uno nuevo. Los
  // administradores no tienen esta restricción.
  const registroExistente = registrosSemana.find((r) => r.fecha === header.fecha) ?? null

  // El de arriba solo ve lo que ya llegó al servidor; si el registro de hoy se
  // guardó sin señal, todavía no existe allá y ese chequeo no lo detecta — por
  // eso también se revisa la cola local, o un operario sin conexión podía
  // registrar el mismo día varias veces (el formulario "se veía vacío" tras
  // guardar y volvían a llenarlo, dejando registros duplicados o a medias al
  // sincronizar).
  const [pendienteLocal, setPendienteLocal] = useState(false)
  useEffect(() => {
    function actualizar() {
      setPendienteLocal(hayRegistroPendiente(header.finca, header.fecha))
    }
    actualizar()
    // Al sincronizar (o al encolar) la cola cambia; hay que volver a revisar
    // para desbloquear el formulario apenas el pendiente ya se envió, y de
    // paso refrescar lo que ve el chequeo del servidor.
    function alCambiarCola() {
      actualizar()
      refetchSemana()
    }
    window.addEventListener(EVENTO_COLA_CAMBIO, alCambiarCola)
    window.addEventListener('online', alCambiarCola)
    return () => {
      window.removeEventListener(EVENTO_COLA_CAMBIO, alCambiarCola)
      window.removeEventListener('online', alCambiarCola)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [header.finca, header.fecha])

  const bloqueadoPorDuplicado = !esAdmin && (registroExistente !== null || pendienteLocal)

  const unificacion = FINCAS_UNIFICADAS[header.finca]
  const bloqueadoPorUnificacion = unificacion !== undefined && header.fecha >= unificacion.fechaCorte

  const bloqueado = bloqueadoPorUnificacion || bloqueadoPorDuplicado

  function limpiarFormulario() {
    const fecha = fechaLocalHoy()
    setHeader({ ...emptyHeader, finca, fecha, semana: getIsoWeek(fecha) })
    setItems([emptyItem()])
    setTransportes([])
    setKilosCanastillasTexto('')
    setKilosFrutaNoVendidaTexto('')
  }

  // Cuando el registro que estaba pendiente de esta finca y fecha se resuelve
  // (se sincroniza, o se descarta por ser un duplicado de antes del bloqueo)
  // mientras la app sigue abierta, el formulario se limpia solo — así no
  // queda lleno con lo de ese registro esperando a que el operario lo borre
  // a mano para poder registrar el siguiente día.
  const pendienteLocalPrevRef = useRef(pendienteLocal)
  useEffect(() => {
    if (pendienteLocalPrevRef.current && !pendienteLocal) {
      limpiarFormulario()
    }
    pendienteLocalPrevRef.current = pendienteLocal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendienteLocal])

  useEffect(() => {
    guardarBorrador(finca, {
      header,
      items: items.map(({ key: _key, ...resto }) => resto),
      transportes: transportes.map(({ key: _key, ...resto }) => resto),
    })
  }, [finca, header, items, transportes])

  function updateHeader<K extends keyof ProduccionHeaderInput>(field: K, value: ProduccionHeaderInput[K]) {
    setHeader((prev) => ({ ...prev, [field]: value }))
  }

  function actualizarKilosCanastillas(texto: string) {
    setKilosCanastillasTexto(texto)
    const kilos = Number(texto)
    updateHeader('canastillas', texto === '' || Number.isNaN(kilos) ? 0 : kilos / CANASTILLA_KG)
  }

  function actualizarKilosFrutaNoVendida(texto: string) {
    setKilosFrutaNoVendidaTexto(texto)
    const kilos = Number(texto)
    updateHeader('fruta_no_vendida', texto === '' || Number.isNaN(kilos) ? 0 : kilos / CANASTILLA_KG)
  }

  const totalRacimos = SEMANAS_RACIMO.reduce((sum, semana) => sum + (header[campoRacimo(semana)] || 0), 0)
  const totalRacimosProcesados = totalRacimos - (header.racimos_recusados || 0)

  const areaTotal = fincas.find((f) => f.nombre === header.finca)?.hectareas ?? null
  const areaHoy = header.area_recorrida ?? 0
  const anioActual = header.fecha.slice(0, 4)
  const areaSemanaPrevia = registrosSemana
    .filter((r) => r.fecha.slice(0, 4) === anioActual && r.fecha !== header.fecha)
    .reduce((sum, r) => sum + (r.area_recorrida ?? 0), 0)
  const areaSemanaAcumulada = areaSemanaPrevia + areaHoy
  const porcentajeDia = areaTotal ? (areaHoy / areaTotal) * 100 : null
  const porcentajeSemana = areaTotal ? (areaSemanaAcumulada / areaTotal) * 100 : null

  function updateItem<K extends keyof ItemDraft>(key: number, field: K, value: ItemDraft[K]) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, [field]: value } : it)))
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()])
  }

  function removeItem(key: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.key !== key) : prev))
  }

  function updateTransporte<K extends keyof TransporteDraft>(key: number, field: K, value: TransporteDraft[K]) {
    setTransportes((prev) => prev.map((t) => (t.key === key ? { ...t, [field]: value } : t)))
  }

  function addTransporte() {
    setTransportes((prev) => [...prev, emptyTransporte()])
  }

  function removeTransporte(key: number) {
    setTransportes((prev) => prev.filter((t) => t.key !== key))
  }

  function pesoDe(referencia: string) {
    const limpia = normalizarReferencia(referencia)
    return referencias.find((r) => r.marca === limpia)?.peso_neto_kg ?? null
  }

  function factorDe(referencia: string) {
    const limpia = normalizarReferencia(referencia)
    return referencias.find((r) => r.marca === limpia)?.factor_conversion ?? null
  }

  function cajas20kgDe(item: ItemDraft) {
    const factor = factorDe(item.referencia)
    return factor === null ? null : item.cantidad_cajas * factor
  }

  const totalCajas = items.reduce((sum, item) => sum + item.cantidad_cajas, 0)
  const totalCajas20kg = items.reduce((sum, item) => sum + (cajas20kgDe(item) ?? 0), 0)
  const kilosCajas20kg = totalCajas20kg * CAJA_20KG_KG
  const kilosCanastillas = (header.canastillas || 0) * CANASTILLA_KG
  const kilosFrutaNoVendida = (header.fruta_no_vendida || 0) * CANASTILLA_KG
  const kilosMerma = kilosCanastillas + kilosFrutaNoVendida
  const pesoNetoRacimo = totalRacimos > 0 ? (kilosCajas20kg + kilosMerma) / totalRacimos : null
  const ratio = totalRacimos > 0 ? totalCajas20kg / totalRacimos : null
  const pesoTotalRacimos = pesoNetoRacimo !== null ? totalRacimos * pesoNetoRacimo : null
  const merma = pesoTotalRacimos !== null && pesoTotalRacimos > 0 ? (kilosMerma / pesoTotalRacimos) * 100 : null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    if (!header.finca) {
      setError('Selecciona una finca.')
      return
    }

    if (bloqueadoPorUnificacion && unificacion) {
      setError(
        `${header.finca} se unificó en ${unificacion.destino} a partir de la semana 42. Ya no se puede registrar aquí — usa ${unificacion.destino} para fechas de esa semana en adelante.`,
      )
      return
    }

    if (bloqueadoPorDuplicado) {
      setError(
        pendienteLocal
          ? 'Ya hay un registro de esta finca y fecha pendiente de enviarse. Espera a que se sincronice antes de registrar otro.'
          : 'Ya existe un registro guardado para esta finca en esta fecha. Edítalo desde Historial en vez de crear uno nuevo.',
      )
      return
    }

    for (const item of items) {
      if (!item.referencia) {
        setError('Cada línea debe tener una referencia seleccionada.')
        return
      }
      if (pesoDe(item.referencia) === null) {
        setError(`"${item.referencia}" no es una referencia del catálogo. Elige una de la lista.`)
        return
      }
      if (item.cantidad_cajas <= 0) {
        setError(`La cantidad de cajas de ${item.referencia} debe ser mayor a 0.`)
        return
      }
    }

    const referenciasUsadas = new Set(items.map((it) => it.referencia))
    if (referenciasUsadas.size !== items.length) {
      setError('No repitas la misma referencia en dos líneas; suma la cantidad en una sola.')
      return
    }

    for (const t of transportes) {
      if (!t.tipo) {
        setError('Selecciona el tipo (Contenedor o Camión) en cada línea de transporte.')
        return
      }
    }

    setSaving(true)
    const user = session?.user

    if (!user) {
      setError('No hay sesión activa.')
      setSaving(false)
      return
    }

    const registroId = crypto.randomUUID()
    const registroPendiente = {
      id: registroId,
      userId: user.id,
      header,
      items: items.map((item) => ({
        id: crypto.randomUUID(),
        referencia: normalizarReferencia(item.referencia),
        cantidad_cajas: item.cantidad_cajas,
        peso_neto_kg: pesoDe(item.referencia) ?? 0,
        cajas_20kg: cajas20kgDe(item) ?? 0,
      })),
      transportes: transportes.map((t) => ({
        id: crypto.randomUUID(),
        tipo: t.tipo,
        hora_llegada: t.hora_llegada || null,
        hora_salida: t.hora_salida || null,
        placa: t.placa || null,
        sello: t.tipo === 'Contenedor' ? t.sello || null : null,
        numero_contenedor: t.tipo === 'Contenedor' ? t.numero_contenedor || null : null,
      })),
      creadoEn: new Date().toISOString(),
      intentos: 0,
      ultimoError: null,
    }

    const resumen: RegistroResumenCompartir = {
      fecha: header.fecha,
      semana: header.semana,
      finca: header.finca,
      horaFinalizacion: header.hora_finalizacion,
      areaTotal,
      areaRecorrida: header.area_recorrida,
      porcentajeDia,
      porcentajeSemana,
      racimosPorEdad: SEMANAS_RACIMO.map((s) => ({
        semana: s,
        racimos: header[campoRacimo(s)] || 0,
        grado: header[campoGrado(s)],
      })),
      totalRacimos,
      racimosRecusados: header.racimos_recusados || 0,
      totalRacimosProcesados,
      canastillas: header.canastillas || 0,
      kilosCanastillas,
      frutaNoVendida: header.fruta_no_vendida || 0,
      kilosFrutaNoVendida,
      referencias: items.map((it) => ({
        referencia: it.referencia,
        cajas: it.cantidad_cajas,
        cajas20kg: cajas20kgDe(it),
      })),
      totalCajas,
      totalCajas20kg,
      kilosCajas20kg,
      pesoNetoRacimo,
      ratio,
      merma,
      transportes: transportes.map((t) => ({
        tipo: t.tipo,
        placa: t.placa,
        sello: t.sello,
        numeroContenedor: t.numero_contenedor,
        horaLlegada: t.hora_llegada,
        horaSalida: t.hora_salida,
      })),
      notas: header.notas ?? '',
    }

    // Sin señal: el registro queda en la cola del celular, pero el formulario
    // NO se limpia — se deja tal como se llenó, para que el operario vea que sí
    // quedó capturado (en vez de verlo en blanco y volver a registrarlo). El
    // aviso de "ya existe un registro pendiente" bloquea el botón de guardar
    // hasta que esto se sincronice.
    if (!navigator.onLine) {
      agregarACola({ ...registroPendiente, resumen })
      setSaving(false)
      onSaved(resumen, true)
      return
    }

    try {
      await conLimite(enviarRegistroPendiente({ ...registroPendiente, resumen }), LIMITE_ENVIO_MS)
      setSaving(false)
      limpiarFormulario()
      onSaved(resumen, false)
      refetchSemana()
    } catch (err) {
      setSaving(false)
      if (esErrorDeRed(err)) {
        agregarACola({ ...registroPendiente, resumen })
        onSaved(resumen, true)
      } else {
        setError(err instanceof Error ? err.message : 'No se pudo guardar el registro.')
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {bloqueadoPorUnificacion && unificacion && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-medium">🔒 Registro bloqueado para {header.finca}.</p>
          <p className="mt-0.5">
            Esta finca se unificó en {unificacion.destino} a partir de la semana 42. Ya no se pueden registrar datos
            nuevos aquí para esta fecha en adelante — lo ya registrado hasta la semana 41 se conserva para revisarlo
            por separado desde{' '}
            <Link to="/registros" className="font-medium underline underline-offset-2 hover:text-amber-950">
              Historial
            </Link>
            .
          </p>
        </div>
      )}

      {!bloqueadoPorUnificacion && bloqueadoPorDuplicado &&
        (pendienteLocal ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-medium">📶 Este registro quedó guardado en el celular, pendiente de enviarse.</p>
            <p className="mt-0.5">
              No se puede crear otro para esta finca y fecha hasta que vuelva la señal y se sincronice solo.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <p className="font-medium">Ya existe un registro guardado para esta finca en esta fecha.</p>
            <p className="mt-0.5">
              No se puede crear un segundo registro el mismo día — edita el que ya está guardado desde{' '}
              <Link to="/registros" className="font-medium underline underline-offset-2 hover:text-amber-950">
                Historial
              </Link>
              .
            </p>
          </div>
        ))}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Fecha">
          <input
            type="date"
            required
            value={header.fecha}
            onChange={(e) => {
              const fecha = e.target.value
              setHeader((prev) => ({ ...prev, fecha, semana: fecha ? getIsoWeek(fecha) : prev.semana }))
            }}
            className={inputClass}
          />
          {header.fecha && <p className="mt-1 text-xs text-gray-500">{diaSemana(header.fecha)}</p>}
        </Field>

        <Field label="Hora de finalización">
          <input
            type="time"
            value={header.hora_finalizacion ?? ''}
            onChange={(e) => updateHeader('hora_finalizacion', e.target.value || null)}
            className={inputClass}
          />
        </Field>

        <Field label="Semana">
          <input
            type="number"
            required
            min={1}
            max={53}
            step="1"
            value={header.semana || ''}
            onChange={(e) => updateHeader('semana', Number(e.target.value))}
            className={inputClass}
          />
        </Field>
      </div>

      <div>
        <SectionHeading>Área recorrida</SectionHeading>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Área total (ha)">
            <input type="text" disabled value={areaTotal !== null ? areaTotal.toLocaleString('es') : '—'} className={`${inputClass} disabled:bg-gray-100`} />
          </Field>
          <Field label="Área recorrida hoy (ha)">
            <input
              type="number"
              min={0}
              step="0.01"
              value={header.area_recorrida ?? ''}
              onChange={(e) => updateHeader('area_recorrida', e.target.value === '' ? null : Number(e.target.value))}
              className={`${inputClass} disabled:bg-gray-100`}
              disabled={!header.finca}
            />
          </Field>
          <Field label="% recorrido del día">
            <input
              type="text"
              disabled
              value={porcentajeDia !== null ? `${porcentajeDia.toFixed(1)}%` : '—'}
              className={`${inputClass} disabled:bg-gray-100`}
            />
          </Field>
          <Field label="% acumulado de la semana">
            <input
              type="text"
              disabled
              value={porcentajeSemana !== null ? `${porcentajeSemana.toFixed(1)}%` : '—'}
              className={`${inputClass} disabled:bg-gray-100`}
            />
          </Field>
        </div>
        {header.finca && areaTotal === null && (
          <p className="mt-2 text-xs text-gray-500">
            Esta finca todavía no tiene hectareaje registrado. Agrégalo en Catálogo → Fincas.
          </p>
        )}
        {areaSemanaAcumulada > 0 && (
          <p className="mt-2 text-xs text-gray-500">
            Acumulado semana {header.semana}: {areaSemanaAcumulada.toLocaleString('es', { maximumFractionDigits: 2 })} ha
            recorridas{areaTotal !== null ? ` de ${areaTotal.toLocaleString('es')} ha` : ''}.
          </p>
        )}
      </div>

      <div>
        <SectionHeading>Racimos cosechados por edad (semanas)</SectionHeading>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {SEMANAS_RACIMO.map((semana) => (
            <div key={semana} className="rounded-lg border border-gray-200 bg-gray-50/60 p-2 transition-colors hover:border-banex-200">
              <p className="mb-1 text-xs font-semibold text-gray-500">Semana {semana}</p>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="mb-0.5 block text-[10px] font-medium text-gray-500">Racimos</span>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={header[campoRacimo(semana)] || ''}
                    onChange={(e) => updateHeader(campoRacimo(semana), Number(e.target.value))}
                    className={inputCompacto}
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[10px] font-medium text-gray-500">Grado</span>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={header[campoGrado(semana)] ?? ''}
                    onChange={(e) =>
                      updateHeader(campoGrado(semana), e.target.value === '' ? null : Number(e.target.value))
                    }
                    className={inputCompacto}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Total racimos cosechados">
            <input type="text" disabled value={totalRacimos} className={`${inputClass} bg-gray-50 font-medium`} />
          </Field>
          <Field label="Racimos recusados">
            <input
              type="number"
              min={0}
              step="1"
              value={header.racimos_recusados || ''}
              onChange={(e) => updateHeader('racimos_recusados', Number(e.target.value))}
              className={inputClass}
            />
          </Field>
          <Field label="Total racimos procesados">
            <input
              type="text"
              disabled
              value={totalRacimosProcesados}
              className={`${inputClass} bg-gray-50 font-medium`}
            />
          </Field>
          <Field label="Promedio de manos">
            <input
              type="number"
              min={0}
              step="0.1"
              value={header.promedio_manos ?? ''}
              onChange={(e) => updateHeader('promedio_manos', e.target.value === '' ? null : Number(e.target.value))}
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      <div>
        <SectionHeading>Canastillas</SectionHeading>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Kilos de canastillas">
            <input
              type="number"
              min={0}
              step="0.01"
              value={kilosCanastillasTexto}
              onChange={(e) => actualizarKilosCanastillas(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Canastillas (19.00 kg c/u)">
            <input
              type="text"
              disabled
              value={header.canastillas ? header.canastillas.toFixed(2) : '0.00'}
              className={`${inputClass} bg-gray-50`}
            />
          </Field>
          <Field label="Kilos de fruta no vendida">
            <input
              type="number"
              min={0}
              step="0.01"
              value={kilosFrutaNoVendidaTexto}
              onChange={(e) => actualizarKilosFrutaNoVendida(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Fruta no vendida (19.00 kg c/u)">
            <input
              type="text"
              disabled
              value={header.fruta_no_vendida ? header.fruta_no_vendida.toFixed(2) : '0.00'}
              className={`${inputClass} bg-gray-50`}
            />
          </Field>
        </div>
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <SectionHeading>Referencias producidas</SectionHeading>
          {referenciasError && <span className="text-xs text-red-600">No se pudo cargar el catálogo</span>}
        </div>

        <div className="flex flex-col gap-3">
          {items.map((item, idx) => {
            const peso = pesoDe(item.referencia)
            const cajas20kg = cajas20kgDe(item)
            return (
              <div key={item.key} className="rounded-xl border border-gray-100 bg-gray-50/40 p-3 transition-colors hover:border-banex-200">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="lg:col-span-2">
                    <Field label="Referencia">
                      <input
                        type="text"
                        required
                        disabled={loadingReferencias}
                        list="referencias-catalogo"
                        autoComplete="off"
                        value={item.referencia}
                        onChange={(e) => updateItem(item.key, 'referencia', e.target.value)}
                        className={inputClass}
                        placeholder={loadingReferencias ? 'Cargando...' : 'Escribe o elige una referencia'}
                      />
                    </Field>
                  </div>

                  <Field label="Cantidad de cajas">
                    <input
                      type="number"
                      required
                      min={1}
                      step="1"
                      value={item.cantidad_cajas || ''}
                      onChange={(e) => updateItem(item.key, 'cantidad_cajas', Number(e.target.value))}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Peso neto (kg)">
                    <input type="text" disabled value={peso ?? '—'} className={`${inputClass} bg-gray-50`} />
                  </Field>

                  <Field label="Cajas 20kg">
                    <input
                      type="text"
                      disabled
                      value={cajas20kg !== null ? cajas20kg.toFixed(2) : '—'}
                      className={`${inputClass} bg-gray-50`}
                    />
                  </Field>

                </div>

                {items.length > 1 && (
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeItem(item.key)}
                      className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 shadow-sm transition-colors hover:bg-red-50"
                    >
                      Quitar línea {idx + 1}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <button
          type="button"
          onClick={addItem}
          className="mt-3 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
        >
          + Agregar referencia
        </button>

        <datalist id="referencias-catalogo">
          {referencias.map((r) => (
            <option key={r.marca} value={r.marca} />
          ))}
        </datalist>
      </div>

      <div className="rounded-xl border border-banex-100 bg-banex-50/50 p-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Field label="Total cajas">
            <input type="text" disabled value={totalCajas} className={`${inputClass} !bg-white font-medium`} />
          </Field>
          <Field label="Total cajas 20kg">
            <input
              type="text"
              disabled
              value={totalCajas20kg.toFixed(2)}
              className={`${inputClass} !bg-white font-medium`}
            />
          </Field>
          <Field label="Kilos cajas 20kg">
            <input type="text" disabled value={kilosCajas20kg.toFixed(2)} className={`${inputClass} !bg-white`} />
          </Field>
          <Field label="Kilos canastillas">
            <input type="text" disabled value={kilosCanastillas.toFixed(2)} className={`${inputClass} !bg-white`} />
          </Field>
          <Field label="Kilos fruta no vendida">
            <input type="text" disabled value={kilosFrutaNoVendida.toFixed(2)} className={`${inputClass} !bg-white`} />
          </Field>
          <Field label="Peso neto de racimo (kg)">
            <input
              type="text"
              disabled
              value={pesoNetoRacimo !== null ? pesoNetoRacimo.toFixed(2) : '—'}
              className={`${inputClass} !bg-white font-medium`}
            />
          </Field>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:w-1/2">
          <Field label="Ratio">
            <input
              type="text"
              disabled
              value={ratio !== null ? ratio.toFixed(2) : '—'}
              className={`${inputClass} !bg-white font-medium`}
            />
          </Field>
          <Field label="Merma (%)">
            <input
              type="text"
              disabled
              value={merma !== null ? `${merma.toFixed(1)}%` : '—'}
              className={`${inputClass} !bg-white font-medium`}
            />
          </Field>
        </div>
        {pesoNetoRacimo === null && (
          <p className="mt-2 text-xs text-gray-500">
            Registra racimos cosechados (semanas 7-12) para calcular el peso neto de racimo.
          </p>
        )}
      </div>

      <div>
        <SectionHeading>Transporte</SectionHeading>

        {transportes.length > 0 && (
          <div className="flex flex-col gap-3">
            {transportes.map((t, idx) => (
              <div key={t.key} className="rounded-xl border border-gray-100 bg-gray-50/40 p-3 transition-colors hover:border-banex-200">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                  <Field label="Tipo de unidad">
                    <select
                      required
                      value={t.tipo}
                      onChange={(e) => updateTransporte(t.key, 'tipo', e.target.value)}
                      className={inputClass}
                    >
                      <option value="" disabled>
                        Selecciona el tipo
                      </option>
                      {TIPOS_TRANSPORTE.map((tipo) => (
                        <option key={tipo} value={tipo}>
                          {tipo}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Placa del vehículo">
                    <input
                      type="text"
                      value={t.placa}
                      onChange={(e) => updateTransporte(t.key, 'placa', e.target.value.toUpperCase())}
                      className={inputClass}
                      placeholder="Ej. ABC123"
                    />
                  </Field>

                  <Field label="Número de contenedor">
                    <input
                      type="text"
                      value={t.numero_contenedor}
                      onChange={(e) => updateTransporte(t.key, 'numero_contenedor', e.target.value.toUpperCase())}
                      disabled={t.tipo !== 'Contenedor'}
                      className={`${inputClass} disabled:bg-gray-100 disabled:text-gray-400`}
                      placeholder={t.tipo === 'Contenedor' ? 'Ej. MSCU1234567' : 'Solo contenedores'}
                    />
                  </Field>

                  <Field label="Número de sello">
                    <input
                      type="text"
                      value={t.sello}
                      onChange={(e) => updateTransporte(t.key, 'sello', e.target.value)}
                      disabled={t.tipo !== 'Contenedor'}
                      className={`${inputClass} disabled:bg-gray-100 disabled:text-gray-400`}
                      placeholder={t.tipo === 'Contenedor' ? 'Ej. SL-123456' : 'Solo contenedores'}
                    />
                  </Field>

                  <Field label="Hora de llegada">
                    <input
                      type="time"
                      value={t.hora_llegada}
                      onChange={(e) => updateTransporte(t.key, 'hora_llegada', e.target.value)}
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Hora de salida">
                    <input
                      type="time"
                      value={t.hora_salida}
                      onChange={(e) => updateTransporte(t.key, 'hora_salida', e.target.value)}
                      className={inputClass}
                    />
                  </Field>
                </div>

                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeTransporte(t.key)}
                    className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 shadow-sm transition-colors hover:bg-red-50"
                  >
                    Quitar unidad {idx + 1}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={addTransporte}
          className="mt-3 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700"
        >
          + Agregar unidad de transporte
        </button>
      </div>

      <div>
        <SectionHeading>Observaciones</SectionHeading>
        <textarea
          value={header.notas ?? ''}
          onChange={(e) => updateHeader('notas', e.target.value)}
          rows={3}
          placeholder="Agrega cualquier comentario sobre este registro (opcional)"
          className={inputClass}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div>
        <button
          type="submit"
          disabled={saving || bloqueado}
          className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50 disabled:hover:bg-banex-600 disabled:hover:shadow-sm"
        >
          {saving
            ? 'Guardando...'
            : bloqueadoPorUnificacion
              ? 'Registro bloqueado'
              : bloqueadoPorDuplicado
                ? pendienteLocal
                  ? 'Pendiente de enviar'
                  : 'Ya existe un registro este día'
                : 'Guardar registro'}
        </button>
      </div>
    </form>
  )
}

const inputClass =
  'w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20 disabled:text-gray-500'

const inputCompacto =
  'w-full min-w-0 rounded-md border border-gray-200 bg-gray-50 px-1.5 py-1 text-xs text-gray-900 transition-colors focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-1 focus:ring-banex-500/20'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  )
}
