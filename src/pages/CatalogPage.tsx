import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../lib/AuthContext'
import { useReferencias } from '../lib/useReferencias'
import { useFincas } from '../lib/useFincas'
import { posicionFinca } from '../lib/ordenFincas'
import { useLotes } from '../lib/useLotes'
import { useLaboresEvaluacion, agregarLabor, cambiarActivoLabor, type LaborEvaluacion } from '../lib/useLaboresEvaluacion'
import { puedeEscribir, usePerfil } from '../lib/usePerfil'
import { usePerfiles } from '../lib/usePerfiles'
import { usePresupuestoSemana } from '../lib/usePresupuestoSemana'
import { useRechazosSemana } from '../lib/useRechazosSemana'
import { crearUsuario, eliminarUsuario, resetearPassword } from '../lib/adminUsuarios'
import { useDraftState } from '../lib/useDraftState'
import { CAJA_20KG_KG } from '../types/produccion'
import type { Referencia } from '../types/produccion'
import type { Finca } from '../types/finca'
import type { Lote } from '../types/lote'
import type { Perfil, PerfilConFincas } from '../types/perfil'
import SectionHeading from '../components/SectionHeading'
import TabButton from '../components/TabButton'
import {
  leerLibroExcel,
  procesarLibroPresupuesto,
  guardarImportacionPresupuesto,
  type ResultadoImportacionPresupuesto,
} from '../lib/importarPresupuestoExcel'
import {
  leerLibroExcel as leerLibroExcelRechazos,
  procesarLibroRechazos,
  guardarImportacionRechazos,
  type ResultadoImportacionRechazos,
} from '../lib/importarRechazosExcel'

const emptyForm = {
  marca: '',
  cajas_pallet: 0,
  peso_neto_kg: 0,
  tipo_caja: 'Convencional' as Referencia['tipo_caja'],
  especificacion: 'Larga' as Referencia['especificacion'],
}

export default function CatalogPage() {
  const [vista, setVista] = useState<'referencias' | 'fincas' | 'lotes' | 'labores' | 'usuarios' | 'presupuesto' | 'rechazos'>(
    'referencias',
  )
  const { perfil, loading } = usePerfil()
  const esAdmin = perfil?.rol === 'admin'
  // El admin_lectura ve las mismas pestañas que el admin (Lotes y Usuarios
  // incluidas), pero sin poder tocar nada ahí.
  const vePanelAdmin = esAdmin || perfil?.rol === 'admin_lectura'

  if (loading) {
    return <p className="py-16 text-center text-sm text-gray-500">Cargando...</p>
  }

  if (perfil?.rol === 'operador') {
    return <Navigate to="/" replace />
  }

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-banex-900 sm:text-2xl">Catálogo</h1>
      <p className="mb-4 text-sm text-gray-500">
        Gestiona las marcas/referencias de cajas, el hectareaje de cada finca{vePanelAdmin && ' y los usuarios'}.
      </p>

      <div className="mb-6 flex gap-1 border-b border-gray-200">
        <TabButton active={vista === 'referencias'} onClick={() => setVista('referencias')}>
          Referencias
        </TabButton>
        <TabButton active={vista === 'fincas'} onClick={() => setVista('fincas')}>
          Fincas
        </TabButton>
        {vePanelAdmin && (
          <TabButton active={vista === 'lotes'} onClick={() => setVista('lotes')}>
            Lotes
          </TabButton>
        )}
        {vePanelAdmin && (
          <TabButton active={vista === 'labores'} onClick={() => setVista('labores')}>
            Labores
          </TabButton>
        )}
        {vePanelAdmin && (
          <TabButton active={vista === 'usuarios'} onClick={() => setVista('usuarios')}>
            Usuarios
          </TabButton>
        )}
        {vePanelAdmin && (
          <TabButton active={vista === 'presupuesto'} onClick={() => setVista('presupuesto')}>
            Presupuesto
          </TabButton>
        )}
        {vePanelAdmin && (
          <TabButton active={vista === 'rechazos'} onClick={() => setVista('rechazos')}>
            Rechazos
          </TabButton>
        )}
      </div>

      {vista === 'referencias' ? (
        <ReferenciasTab />
      ) : vista === 'fincas' ? (
        <FincasTab />
      ) : vista === 'lotes' ? (
        vePanelAdmin ? <LotesTab /> : null
      ) : vista === 'labores' ? (
        vePanelAdmin ? <LaboresTab /> : null
      ) : vista === 'usuarios' ? (
        vePanelAdmin ? <UsuariosTab /> : null
      ) : vista === 'presupuesto' ? (
        vePanelAdmin ? <PresupuestoTab /> : null
      ) : vePanelAdmin ? (
        <RechazosTab />
      ) : null}
    </div>
  )
}

function ReferenciasTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { referencias, loading, error, refetch } = useReferencias()
  const [form, setForm, limpiarForm] = useDraftState('approban_borrador_nueva_referencia', emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deletingMarca, setDeletingMarca] = useState<string | null>(null)

  const factorConversion = form.peso_neto_kg > 0 ? form.peso_neto_kg / CAJA_20KG_KG : 0

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const marca = form.marca.trim().toUpperCase()

    if (!marca) {
      setFormError('Escribe el nombre de la marca/referencia.')
      return
    }
    if (form.peso_neto_kg <= 0) {
      setFormError('El peso neto debe ser mayor a 0.')
      return
    }
    if (form.cajas_pallet <= 0) {
      setFormError('Las cajas por pallet deben ser mayor a 0.')
      return
    }
    if (referencias.some((r) => r.marca === marca)) {
      setFormError(`Ya existe una referencia llamada "${marca}".`)
      return
    }

    setSaving(true)
    const { error: insertError } = await supabase.from('referencias').insert({
      marca,
      cajas_pallet: form.cajas_pallet,
      peso_neto_kg: form.peso_neto_kg,
      factor_conversion: factorConversion,
      tipo_caja: form.tipo_caja,
      especificacion: form.especificacion,
    })
    setSaving(false)

    if (insertError) {
      setFormError(insertError.message)
      return
    }

    limpiarForm()
    refetch()
  }

  async function handleDelete(marca: string) {
    if (!confirm(`¿Eliminar la referencia "${marca}"? Si ya se usó en algún registro, no se podrá eliminar.`)) return
    setDeletingMarca(marca)
    const { error: deleteError } = await supabase.from('referencias').delete().eq('marca', marca)
    setDeletingMarca(null)

    if (deleteError) {
      alert(
        deleteError.code === '23503'
          ? `No se puede eliminar "${marca}": ya está usada en registros de producción existentes.`
          : `No se pudo eliminar: ${deleteError.message}`,
      )
      return
    }
    refetch()
  }

  return (
    <>
      {escritura && (
      <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-6">
        <SectionHeading>Agregar referencia</SectionHeading>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <Field label="Marca / referencia">
              <input
                type="text"
                required
                value={form.marca}
                onChange={(e) => setForm((f) => ({ ...f, marca: e.target.value }))}
                className={inputClass}
                placeholder="Ej. NUEVAREF20X5RA"
              />
            </Field>
          </div>

          <Field label="Cajas por pallet">
            <input
              type="number"
              required
              min={1}
              step="1"
              value={form.cajas_pallet || ''}
              onChange={(e) => setForm((f) => ({ ...f, cajas_pallet: Number(e.target.value) }))}
              className={inputClass}
            />
          </Field>

          <Field label="Peso neto (kg)">
            <input
              type="number"
              required
              min={0}
              step="0.01"
              value={form.peso_neto_kg || ''}
              onChange={(e) => setForm((f) => ({ ...f, peso_neto_kg: Number(e.target.value) }))}
              className={inputClass}
            />
          </Field>

          <Field label="Factor de conversión">
            <input type="text" disabled value={factorConversion ? factorConversion.toFixed(4) : '—'} className={`${inputClass} bg-gray-50`} />
          </Field>

          <Field label="Tipo de caja">
            <select
              value={form.tipo_caja}
              onChange={(e) => setForm((f) => ({ ...f, tipo_caja: e.target.value as Referencia['tipo_caja'] }))}
              className={inputClass}
            >
              <option value="Convencional">Convencional</option>
              <option value="Orgánica">Orgánica</option>
            </select>
          </Field>

          <Field label="Especificación">
            <select
              value={form.especificacion}
              onChange={(e) => setForm((f) => ({ ...f, especificacion: e.target.value as Referencia['especificacion'] }))}
              className={inputClass}
            >
              <option value="Larga">Larga</option>
              <option value="Corta">Corta</option>
            </select>
          </Field>

          {formError && <p className="text-sm text-red-600 sm:col-span-2 lg:col-span-6">{formError}</p>}

          <div className="sm:col-span-2 lg:col-span-6">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Agregar referencia'}
            </button>
          </div>
        </form>
      </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>Referencias existentes ({referencias.length})</SectionHeading>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Marca</th>
                  <th className="py-2 pr-3 font-medium">Cajas/pallet</th>
                  <th className="py-2 pr-3 font-medium">Peso neto (kg)</th>
                  <th className="py-2 pr-3 font-medium">Factor</th>
                  <th className="py-2 pr-3 font-medium">Tipo</th>
                  <th className="py-2 pr-3 font-medium">Especificación</th>
                  <th className="py-2 pr-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {referencias.map((r) => (
                  <ReferenciaRow
                    key={r.marca}
                    referencia={r}
                    deleting={deletingMarca === r.marca}
                    escritura={escritura}
                    onDelete={() => handleDelete(r.marca)}
                    onSaved={refetch}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function ReferenciaRow({
  referencia,
  deleting,
  escritura,
  onDelete,
  onSaved,
}: {
  referencia: Referencia
  deleting: boolean
  escritura: boolean
  onDelete: () => void
  onSaved: () => void
}) {
  const [draftCajasPallet, setDraftCajasPallet] = useState(String(referencia.cajas_pallet))
  const [draftPesoNeto, setDraftPesoNeto] = useState(String(referencia.peso_neto_kg))
  const [draftTipoCaja, setDraftTipoCaja] = useState(referencia.tipo_caja)
  const [draftEspecificacion, setDraftEspecificacion] = useState(referencia.especificacion)
  const [busy, setBusy] = useState(false)
  const [rowError, setRowError] = useState<string | null>(null)

  const cajasPalletValue = Number(draftCajasPallet)
  const pesoNetoValue = Number(draftPesoNeto)
  const factorConversion = pesoNetoValue > 0 ? pesoNetoValue / CAJA_20KG_KG : 0

  const dirty =
    cajasPalletValue !== referencia.cajas_pallet ||
    pesoNetoValue !== referencia.peso_neto_kg ||
    draftTipoCaja !== referencia.tipo_caja ||
    draftEspecificacion !== referencia.especificacion

  async function guardar() {
    setRowError(null)
    if (!(cajasPalletValue > 0)) {
      setRowError('Las cajas por pallet deben ser mayor a 0.')
      return
    }
    if (!(pesoNetoValue > 0)) {
      setRowError('El peso neto debe ser mayor a 0.')
      return
    }

    setBusy(true)
    const { error } = await supabase
      .from('referencias')
      .update({
        cajas_pallet: cajasPalletValue,
        peso_neto_kg: pesoNetoValue,
        factor_conversion: factorConversion,
        tipo_caja: draftTipoCaja,
        especificacion: draftEspecificacion,
      })
      .eq('marca', referencia.marca)
    setBusy(false)

    if (error) {
      setRowError(error.message)
      return
    }
    onSaved()
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 pr-3 font-medium text-gray-900">{referencia.marca}</td>
      <td className="py-1.5 pr-3">
        <div className="w-20">
          <input
            type="number"
            min={1}
            step="1"
            disabled={!escritura}
            value={draftCajasPallet}
            onChange={(e) => setDraftCajasPallet(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-24">
          <input
            type="number"
            min={0}
            step="0.01"
            disabled={!escritura}
            value={draftPesoNeto}
            onChange={(e) => setDraftPesoNeto(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">{factorConversion ? factorConversion.toFixed(4) : '—'}</td>
      <td className="py-1.5 pr-3">
        <select
          value={draftTipoCaja}
          disabled={!escritura}
          onChange={(e) => setDraftTipoCaja(e.target.value as Referencia['tipo_caja'])}
          className={`${inputClass} disabled:bg-gray-100`}
        >
          <option value="Convencional">Convencional</option>
          <option value="Orgánica">Orgánica</option>
        </select>
      </td>
      <td className="py-1.5 pr-3">
        <select
          value={draftEspecificacion}
          disabled={!escritura}
          onChange={(e) => setDraftEspecificacion(e.target.value as Referencia['especificacion'])}
          className={`${inputClass} disabled:bg-gray-100`}
        >
          <option value="Larga">Larga</option>
          <option value="Corta">Corta</option>
        </select>
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">
        {escritura && (
          <div className="flex items-center gap-2">
            <button
              onClick={guardar}
              disabled={!dirty || busy}
              className="rounded-md bg-banex-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar
            </button>
            <button
              onClick={onDelete}
              disabled={deleting}
              className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              Eliminar
            </button>
          </div>
        )}
        {rowError && <p className="mt-1 text-xs text-red-600">{rowError}</p>}
      </td>
    </tr>
  )
}

function FincasTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { fincas, loading, error, refetch } = useFincas()
  const totalHectareas = fincas.reduce((sum, f) => sum + (f.hectareas ?? 0), 0)
  const empresasExistentes = Array.from(new Set(fincas.map((f) => f.empresa).filter((e): e is string => !!e))).sort()

  const [nombreNuevo, setNombreNuevo, limpiarNombreNuevo] = useDraftState('approban_borrador_nueva_finca', '')
  const [formError, setFormError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  async function agregarFinca(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const nombre = nombreNuevo.trim().toUpperCase()
    if (!nombre) {
      setFormError('Escribe el nombre de la finca.')
      return
    }
    if (fincas.some((f) => f.nombre === nombre)) {
      setFormError(`Ya existe una finca llamada "${nombre}".`)
      return
    }

    setCreando(true)
    const { error: insertError } = await supabase.from('fincas').insert({ nombre })
    setCreando(false)

    if (insertError) {
      setFormError(insertError.message)
      return
    }

    limpiarNombreNuevo()
    refetch()
  }

  return (
    <>
      {escritura && (
      <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-6">
        <SectionHeading>Agregar finca</SectionHeading>
        <form onSubmit={agregarFinca} className="flex flex-wrap items-end gap-3">
          <Field label="Nombre de la finca">
            <input
              type="text"
              required
              value={nombreNuevo}
              onChange={(e) => setNombreNuevo(e.target.value)}
              className={inputClass}
              placeholder="Ej. SANTA ROSA"
            />
          </Field>
          <button
            type="submit"
            disabled={creando}
            className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
          >
            {creando ? 'Guardando...' : 'Agregar finca'}
          </button>
        </form>
        {formError && <p className="mt-2 text-sm text-red-600">{formError}</p>}
      </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="mb-3 flex items-center justify-between">
          <SectionHeading>Hectareaje y ubicación por finca ({fincas.length})</SectionHeading>
          {totalHectareas > 0 && (
            <span className="text-sm text-gray-500">
              Total: <span className="font-medium text-banex-800">{totalHectareas.toLocaleString('es')} ha</span>
            </span>
          )}
        </div>
        <p className="mb-3 text-xs text-gray-500">
          La finca que agregues aquí aparece automáticamente en Registrar, Historial, Reportes y Plan. La
          latitud/longitud se usa para mostrar el pronóstico del clima en Registrar. El responsable es solo
          información de referencia por ahora: todavía no crea una cuenta de acceso para esa persona.
        </p>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Finca</th>
                  <th className="py-2 pr-3 font-medium">Empresa</th>
                  <th className="py-2 pr-3 font-medium">Hectareaje (ha)</th>
                  <th className="py-2 pr-3 font-medium">Latitud</th>
                  <th className="py-2 pr-3 font-medium">Longitud</th>
                  <th className="py-2 pr-3 font-medium">Responsable</th>
                  <th className="py-2 pr-3 font-medium">Correo del responsable</th>
                  <th className="py-2 pr-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {fincas.map((f) => (
                  <FincaRow key={f.nombre} finca={f} escritura={escritura} onSaved={refetch} />
                ))}
              </tbody>
            </table>
            <datalist id="empresas-existentes">
              {empresasExistentes.map((e) => (
                <option key={e} value={e} />
              ))}
            </datalist>
          </div>
        )}
      </div>
    </>
  )
}

function FincaRow({
  finca,
  escritura,
  onSaved,
}: {
  finca: Finca
  escritura: boolean
  onSaved: () => void
}) {
  const nombre = finca.nombre
  const [draftEmpresa, setDraftEmpresa] = useState(finca.empresa ?? '')
  const [draftHectareas, setDraftHectareas] = useState<string>(finca.hectareas != null ? String(finca.hectareas) : '')
  const [draftLat, setDraftLat] = useState<string>(finca.latitud != null ? String(finca.latitud) : '')
  const [draftLon, setDraftLon] = useState<string>(finca.longitud != null ? String(finca.longitud) : '')
  const [draftResponsableNombre, setDraftResponsableNombre] = useState(finca.responsable_nombre ?? '')
  const [draftResponsableCorreo, setDraftResponsableCorreo] = useState(finca.responsable_correo ?? '')
  const [busy, setBusy] = useState(false)

  const empresaValue = draftEmpresa.trim() === '' ? null : draftEmpresa.trim()
  const hectareasValue = draftHectareas === '' ? null : Number(draftHectareas)
  const latValue = draftLat === '' ? null : Number(draftLat)
  const lonValue = draftLon === '' ? null : Number(draftLon)
  const responsableNombreValue = draftResponsableNombre.trim() === '' ? null : draftResponsableNombre.trim()
  const responsableCorreoValue = draftResponsableCorreo.trim() === '' ? null : draftResponsableCorreo.trim()
  const dirty =
    empresaValue !== finca.empresa ||
    hectareasValue !== finca.hectareas ||
    latValue !== finca.latitud ||
    lonValue !== finca.longitud ||
    responsableNombreValue !== finca.responsable_nombre ||
    responsableCorreoValue !== finca.responsable_correo

  async function guardar() {
    setBusy(true)
    const { error } = await supabase.from('fincas').upsert({
      nombre,
      empresa: empresaValue,
      hectareas: hectareasValue,
      latitud: latValue,
      longitud: lonValue,
      responsable_nombre: responsableNombreValue,
      responsable_correo: responsableCorreoValue,
    })
    setBusy(false)
    if (error) {
      alert(`No se pudo guardar: ${error.message}`)
      return
    }
    onSaved()
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 pr-3 font-medium text-gray-900">{nombre}</td>
      <td className="py-1.5 pr-3">
        <div className="w-32">
          <input
            type="text"
            list="empresas-existentes"
            disabled={!escritura}
            value={draftEmpresa}
            onChange={(e) => setDraftEmpresa(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="Ej. BANEX"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-28">
          <input
            type="number"
            min={0}
            step="0.01"
            disabled={!escritura}
            value={draftHectareas}
            onChange={(e) => setDraftHectareas(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="—"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-28">
          <input
            type="number"
            step="0.000001"
            disabled={!escritura}
            value={draftLat}
            onChange={(e) => setDraftLat(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="Ej. 10.7"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-28">
          <input
            type="number"
            step="0.000001"
            disabled={!escritura}
            value={draftLon}
            onChange={(e) => setDraftLon(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="Ej. -74.2"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-36">
          <input
            type="text"
            disabled={!escritura}
            value={draftResponsableNombre}
            onChange={(e) => setDraftResponsableNombre(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="Nombre"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-44">
          <input
            type="email"
            disabled={!escritura}
            value={draftResponsableCorreo}
            onChange={(e) => setDraftResponsableCorreo(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="correo@ejemplo.com"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">
        {escritura && (
          <button
            onClick={guardar}
            disabled={!dirty || busy}
            className="rounded-md bg-banex-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Guardar
          </button>
        )}
      </td>
    </tr>
  )
}

function LotesTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { fincas } = useFincas()
  const { lotes, loading, error, refetch } = useLotes()
  const [finca, setFinca] = useState('')
  const fincaActiva = finca || fincas[0]?.nombre || ''
  const lotesFinca = lotes.filter((l) => l.finca === fincaActiva)

  const [nombreNuevo, setNombreNuevo] = useState('')
  const [hectareasNuevo, setHectareasNuevo] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  async function agregarLote(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const nombre = nombreNuevo.trim()
    if (!nombre) {
      setFormError('Escribe el nombre o número del lote.')
      return
    }
    if (lotesFinca.some((l) => l.nombre.toLowerCase() === nombre.toLowerCase())) {
      setFormError(`"${fincaActiva}" ya tiene un lote llamado "${nombre}".`)
      return
    }

    setCreando(true)
    const { error: insertError } = await supabase.from('lotes').insert({
      finca: fincaActiva,
      nombre,
      hectareas: hectareasNuevo === '' ? null : Number(hectareasNuevo),
    })
    setCreando(false)

    if (insertError) {
      setFormError(insertError.message)
      return
    }
    setNombreNuevo('')
    setHectareasNuevo('')
    refetch()
  }

  return (
    <>
      {escritura && (
      <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-6">
        <SectionHeading>Agregar lote</SectionHeading>
        <form onSubmit={agregarLote} className="flex flex-wrap items-end gap-3">
          <Field label="Finca">
            <select value={fincaActiva} onChange={(e) => setFinca(e.target.value)} className={inputClass}>
              {fincas.map((f) => (
                <option key={f.nombre} value={f.nombre}>
                  {f.nombre}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Nombre o número del lote">
            <input
              type="text"
              required
              value={nombreNuevo}
              onChange={(e) => setNombreNuevo(e.target.value)}
              className={inputClass}
              placeholder="Ej. 1"
            />
          </Field>
          <Field label="Hectareaje (ha)">
            <input
              type="number"
              min={0}
              step="0.01"
              value={hectareasNuevo}
              onChange={(e) => setHectareasNuevo(e.target.value)}
              className={inputClass}
              placeholder="—"
            />
          </Field>
          <button
            type="submit"
            disabled={creando}
            className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
          >
            {creando ? 'Guardando...' : 'Agregar lote'}
          </button>
        </form>
        {formError && <p className="mt-2 text-sm text-red-600">{formError}</p>}
      </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>
          Lotes de {fincaActiva || '—'} ({lotesFinca.length})
        </SectionHeading>
        <p className="mb-3 text-xs text-gray-500">
          Estos lotes son los que aparecen para registrar embolses de esta finca.
        </p>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : lotesFinca.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Esta finca todavía no tiene lotes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Lote</th>
                  <th className="py-2 pr-3 font-medium">Hectareaje (ha)</th>
                  <th className="py-2 pr-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {lotesFinca.map((l) => (
                  <LoteRow key={l.id} lote={l} escritura={escritura} onChanged={refetch} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function LoteRow({ lote, escritura, onChanged }: { lote: Lote; escritura: boolean; onChanged: () => void }) {
  const [draftNombre, setDraftNombre] = useState(lote.nombre)
  const [draftHectareas, setDraftHectareas] = useState(lote.hectareas != null ? String(lote.hectareas) : '')
  const [busy, setBusy] = useState(false)

  const hectareasValue = draftHectareas === '' ? null : Number(draftHectareas)
  const dirty = draftNombre.trim() !== lote.nombre || hectareasValue !== lote.hectareas

  async function guardar() {
    setBusy(true)
    const { error } = await supabase
      .from('lotes')
      .update({ nombre: draftNombre.trim(), hectareas: hectareasValue })
      .eq('id', lote.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo guardar: ${error.message}`)
      return
    }
    onChanged()
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar el lote "${lote.nombre}"? También se borran sus embolses registrados.`)) return
    setBusy(true)
    const { error } = await supabase.from('lotes').delete().eq('id', lote.id)
    setBusy(false)
    if (error) {
      alert(`No se pudo eliminar: ${error.message}`)
      return
    }
    onChanged()
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 pr-3">
        <div className="w-28">
          <input
            type="text"
            disabled={!escritura}
            value={draftNombre}
            onChange={(e) => setDraftNombre(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
          />
        </div>
      </td>
      <td className="py-1.5 pr-3">
        <div className="w-28">
          <input
            type="number"
            min={0}
            step="0.01"
            disabled={!escritura}
            value={draftHectareas}
            onChange={(e) => setDraftHectareas(e.target.value)}
            className={`${inputClass} disabled:bg-gray-100`}
            placeholder="—"
          />
        </div>
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">
        {escritura && (
          <div className="flex gap-2">
            <button
              onClick={guardar}
              disabled={!dirty || busy}
              className="rounded-md bg-banex-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar
            </button>
            <button
              onClick={eliminar}
              disabled={busy}
              className="rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              Eliminar
            </button>
          </div>
        )}
      </td>
    </tr>
  )
}

function LaboresTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { labores, loading, error, refetch } = useLaboresEvaluacion()

  const [nombreNuevo, setNombreNuevo] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)

  async function agregar(e: FormEvent) {
    e.preventDefault()
    setFormError(null)

    const nombre = nombreNuevo.trim()
    if (!nombre) {
      setFormError('Escribe el nombre de la labor.')
      return
    }
    if (labores.some((l) => l.nombre.toLowerCase() === nombre.toLowerCase())) {
      setFormError(`Ya existe una labor llamada "${nombre}".`)
      return
    }

    setCreando(true)
    try {
      await agregarLabor(nombre)
      setNombreNuevo('')
      refetch()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar la labor.')
    } finally {
      setCreando(false)
    }
  }

  return (
    <>
      {escritura && (
        <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-6">
          <SectionHeading>Agregar labor</SectionHeading>
          <form onSubmit={agregar} className="flex flex-wrap items-end gap-3">
            <Field label="Nombre de la labor">
              <input
                type="text"
                required
                value={nombreNuevo}
                onChange={(e) => setNombreNuevo(e.target.value)}
                className={inputClass}
                placeholder="Ej. Deschante"
              />
            </Field>
            <button
              type="submit"
              disabled={creando}
              className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
            >
              {creando ? 'Guardando...' : 'Agregar labor'}
            </button>
          </form>
          {formError && <p className="mt-2 text-sm text-red-600">{formError}</p>}
        </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>Labores evaluables ({labores.length})</SectionHeading>
        <p className="mb-3 text-xs text-gray-500">
          Son las labores que aparecen para elegir en el menú "Evaluación de labores". Desactivar una no borra las
          evaluaciones ya hechas con ella, solo deja de ofrecerse para registrar nuevas.
        </p>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : labores.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Todavía no hay labores en el catálogo.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Labor</th>
                  <th className="py-2 pr-3 font-medium">Estado</th>
                  <th className="py-2 pr-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {labores.map((l) => (
                  <LaborRow key={l.id} labor={l} escritura={escritura} onChanged={refetch} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function LaborRow({ labor, escritura, onChanged }: { labor: LaborEvaluacion; escritura: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)

  async function cambiar() {
    setBusy(true)
    try {
      await cambiarActivoLabor(labor.id, !labor.activo)
      onChanged()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo actualizar la labor.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <tr className="border-b border-gray-100">
      <td className="py-1.5 pr-3 font-medium text-gray-900">{labor.nombre}</td>
      <td className="py-1.5 pr-3">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
            labor.activo ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-500'
          }`}
        >
          {labor.activo ? 'Activa' : 'Inactiva'}
        </span>
      </td>
      <td className="py-1.5 pr-3 whitespace-nowrap">
        {escritura && (
          <button
            onClick={cambiar}
            disabled={busy}
            className="rounded-md border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700 disabled:opacity-50"
          >
            {labor.activo ? 'Desactivar' : 'Reactivar'}
          </button>
        )}
      </td>
    </tr>
  )
}

interface DraftUsuario {
  usuario: string
  nombre: string
  rol: Perfil['rol']
  fincas: string[]
}

const draftUsuarioInicial: DraftUsuario = { usuario: '', nombre: '', rol: 'operador', fincas: [] }

function UsuariosTab() {
  const { perfil: perfilActual } = usePerfil()
  const escritura = puedeEscribir(perfilActual)
  const { fincas } = useFincas()
  const { perfiles, loading, error, refetch } = usePerfiles()

  const [draft, setDraft, limpiarDraft] = useDraftState('approban_borrador_crear_usuario', draftUsuarioInicial)
  // La contraseña nunca se guarda en localStorage (quedaría en texto plano).
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [creado, setCreado] = useState<{ usuario: string; password: string } | null>(null)

  function actualizarDraft<K extends keyof DraftUsuario>(campo: K, valor: DraftUsuario[K]) {
    setDraft((prev) => ({ ...prev, [campo]: valor }))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setCreado(null)

    if (draft.rol !== 'admin' && draft.fincas.length === 0) {
      setFormError('Selecciona al menos una finca para el nuevo usuario.')
      return
    }

    setCreando(true)
    try {
      await crearUsuario({
        usuario: draft.usuario,
        password,
        nombre: draft.nombre.trim() || null,
        rol: draft.rol,
        fincas: draft.rol !== 'admin' ? draft.fincas : [],
      })
      setCreado({ usuario: draft.usuario.trim().toLowerCase(), password })
      limpiarDraft()
      setPassword('')
      refetch()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo crear el usuario.')
    } finally {
      setCreando(false)
    }
  }

  return (
    <>
      {escritura && (
      <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-6">
        <SectionHeading>Crear usuario</SectionHeading>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Usuario (para iniciar sesión)">
            <input
              type="text"
              required
              value={draft.usuario}
              onChange={(e) => actualizarDraft('usuario', e.target.value)}
              className={inputClass}
              placeholder="Ej. jperez"
            />
          </Field>
          <Field label="Nombre completo">
            <input
              type="text"
              value={draft.nombre}
              onChange={(e) => actualizarDraft('nombre', e.target.value)}
              className={inputClass}
              placeholder="Ej. Juan Pérez"
            />
          </Field>
          <Field label="Contraseña">
            <input
              type="text"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder="Mínimo 6 caracteres"
            />
          </Field>
          <Field label="Rol">
            <select
              value={draft.rol}
              onChange={(e) => actualizarDraft('rol', e.target.value as Perfil['rol'])}
              className={inputClass}
            >
              <option value="operador">Operador (solo su finca)</option>
              <option value="admin_lectura">Administrador 2 (ve sus fincas, no edita)</option>
              <option value="admin">Administrador (ve todo)</option>
            </select>
          </Field>
          {draft.rol !== 'admin' && (
            <div className="sm:col-span-2 lg:col-span-5">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Fincas asignadas (puede ingresar a todas con el mismo usuario)
              </span>
              <SelectorFincas fincas={fincas} seleccionadas={draft.fincas} onChange={(f) => actualizarDraft('fincas', f)} />
            </div>
          )}

          {formError && <p className="text-sm text-red-600 sm:col-span-2 lg:col-span-5">{formError}</p>}

          <div className="sm:col-span-2 lg:col-span-5">
            <button
              type="submit"
              disabled={creando}
              className="rounded-lg bg-banex-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 hover:shadow-md disabled:opacity-50"
            >
              {creando ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        </form>

        {creado && (
          <p className="mt-3 rounded-lg bg-banex-50 px-3 py-2 text-sm text-banex-800">
            Usuario <strong>{creado.usuario}</strong> creado con contraseña <strong>{creado.password}</strong>.
            Compártela ahora con esa persona — no se vuelve a mostrar.
          </p>
        )}
      </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <SectionHeading>Usuarios existentes ({perfiles.length})</SectionHeading>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : error ? (
          <p className="py-8 text-center text-sm text-red-600">{error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Usuario</th>
                  <th className="py-2 pr-3 font-medium">Nombre</th>
                  <th className="py-2 pr-3 font-medium">Rol</th>
                  <th className="py-2 pr-3 font-medium">Finca</th>
                  <th className="py-2 pr-3 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {perfiles.map((p) => (
                  <PerfilRow key={p.user_id} perfil={p} fincas={fincas} escritura={escritura} onChanged={refetch} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

function PerfilRow({
  perfil,
  fincas,
  escritura,
  onChanged,
}: {
  perfil: PerfilConFincas
  fincas: Finca[]
  escritura: boolean
  onChanged: () => void
}) {
  const [draftRol, setDraftRol] = useState<Perfil['rol']>(perfil.rol)
  const [draftFincas, setDraftFincas] = useState<string[]>(perfil.fincas)
  const [draftNombre, setDraftNombre] = useState(perfil.nombre ?? '')
  const [editandoFincas, setEditandoFincas] = useState(false)
  const [busy, setBusy] = useState(false)

  const mismasFincas =
    draftFincas.length === perfil.fincas.length && draftFincas.every((f) => perfil.fincas.includes(f))
  const dirty = draftRol !== perfil.rol || !mismasFincas || draftNombre.trim() !== (perfil.nombre ?? '')

  async function guardar() {
    if (draftRol !== 'admin' && draftFincas.length === 0) {
      alert('Selecciona al menos una finca para este usuario.')
      return
    }
    setBusy(true)
    const fincasFinales = draftRol === 'admin' ? [] : draftFincas

    const { error: rolError } = await supabase
      .from('perfiles')
      .update({ rol: draftRol, finca: fincasFinales[0] ?? null, nombre: draftNombre.trim() || null })
      .eq('user_id', perfil.user_id)
    if (rolError) {
      setBusy(false)
      alert(`No se pudo guardar: ${rolError.message}`)
      return
    }

    const aQuitar = perfil.fincas.filter((f) => !fincasFinales.includes(f))
    const aAgregar = fincasFinales.filter((f) => !perfil.fincas.includes(f))

    if (aQuitar.length > 0) {
      const { error } = await supabase
        .from('perfil_fincas')
        .delete()
        .eq('user_id', perfil.user_id)
        .in('finca', aQuitar)
      if (error) {
        setBusy(false)
        alert(`No se pudieron quitar las fincas: ${error.message}`)
        return
      }
    }
    if (aAgregar.length > 0) {
      const { error } = await supabase
        .from('perfil_fincas')
        .insert(aAgregar.map((finca) => ({ user_id: perfil.user_id, finca })))
      if (error) {
        setBusy(false)
        alert(`No se pudieron agregar las fincas: ${error.message}`)
        return
      }
    }

    setBusy(false)
    setEditandoFincas(false)
    onChanged()
  }

  async function resetear() {
    const nueva = prompt(`Nueva contraseña para "${perfil.usuario}" (mínimo 6 caracteres):`)
    if (!nueva) return
    if (nueva.length < 6) {
      alert('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    setBusy(true)
    try {
      await resetearPassword(perfil.usuario, nueva)
      alert(`Contraseña de "${perfil.usuario}" actualizada.`)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo resetear la contraseña.')
    } finally {
      setBusy(false)
    }
  }

  async function eliminar() {
    if (!confirm(`¿Eliminar el usuario "${perfil.usuario}"? Esta acción no se puede deshacer.`)) return
    setBusy(true)
    try {
      await eliminarUsuario(perfil.usuario)
      onChanged()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'No se pudo eliminar el usuario.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <tr className="border-b border-gray-100">
        <td className="py-1.5 pr-3 font-medium text-gray-900">{perfil.usuario}</td>
        <td className="py-1.5 pr-3">
          <input
            type="text"
            value={draftNombre}
            disabled={!escritura}
            onChange={(e) => setDraftNombre(e.target.value)}
            placeholder="Sin nombre"
            className={`${inputClass} w-36 disabled:bg-gray-100`}
          />
        </td>
        <td className="py-1.5 pr-3">
          <select
            value={draftRol}
            disabled={!escritura}
            onChange={(e) => setDraftRol(e.target.value as Perfil['rol'])}
            className={`${inputClass} w-36 disabled:bg-gray-100`}
          >
            <option value="operador">Operador</option>
            <option value="admin_lectura">Administrador 2</option>
            <option value="admin">Administrador</option>
          </select>
        </td>
        <td className="py-1.5 pr-3">
          {draftRol === 'admin' ? (
            <span className="text-xs text-gray-500">Todas</span>
          ) : (
            <div>
              <div className="mb-1 flex flex-wrap gap-1">
                {draftFincas.length === 0 ? (
                  <span className="text-xs text-gray-400">Sin fincas</span>
                ) : (
                  draftFincas.map((f) => (
                    <span
                      key={f}
                      className="rounded-full bg-banex-50 px-2 py-0.5 text-[11px] font-medium text-banex-700"
                    >
                      {f}
                    </span>
                  ))
                )}
              </div>
              {escritura && (
                <button
                  type="button"
                  onClick={() => setEditandoFincas((v) => !v)}
                  className="text-[11px] font-medium text-banex-600 underline underline-offset-2 hover:text-banex-800"
                >
                  {editandoFincas ? 'Ocultar' : 'Editar fincas'}
                </button>
              )}
            </div>
          )}
        </td>
        <td className="py-1.5 pr-3 whitespace-nowrap">
          {escritura && (
            <div className="flex items-center gap-2">
              <button
                onClick={guardar}
                disabled={!dirty || busy}
                className="rounded-md bg-banex-600 px-3 py-1 text-xs font-medium text-white shadow-sm transition-colors hover:bg-banex-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Guardar
              </button>
              <button
                onClick={resetear}
                disabled={busy}
                className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700 transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700 disabled:opacity-50"
              >
                Resetear clave
              </button>
              <button
                onClick={eliminar}
                disabled={busy}
                className="rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
              >
                Eliminar
              </button>
            </div>
          )}
        </td>
      </tr>
      {editandoFincas && draftRol !== 'admin' && (
        <tr className="border-b border-gray-100 bg-gray-50/60">
          <td colSpan={5} className="px-3 py-3">
            <SelectorFincas fincas={fincas} seleccionadas={draftFincas} onChange={setDraftFincas} />
          </td>
        </tr>
      )}
    </>
  )
}

function PresupuestoTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { session } = useAuth()
  const { filas, loading, refetch } = usePresupuestoSemana()

  const [arrastrando, setArrastrando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacionPresupuesto | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [fincaVista, setFincaVista] = useState('TOTAL')
  const inputRef = useRef<HTMLInputElement>(null)

  async function procesarArchivo(file: File) {
    setError(null)
    setResultado(null)
    setGuardadoOk(false)
    setNombreArchivo(file.name)

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Ese archivo no es .xlsx. Ábrelo en Excel y usa Archivo → Guardar como → "Libro de Excel (*.xlsx)", y sube ese archivo.')
      return
    }

    setProcesando(true)
    try {
      const workbook = await leerLibroExcel(file)
      setResultado(procesarLibroPresupuesto(workbook))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo. ¿Seguro que tiene una hoja "Total"?')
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
      await guardarImportacionPresupuesto(supabase, resultado, userId)
      try {
        localStorage.removeItem('approban_cache_presupuesto_semana_v2')
        localStorage.removeItem('approban_cache_resumen_general_v3')
      } catch {
        // localStorage no disponible: sin caché que limpiar, sin consecuencia.
      }
      setGuardadoOk(true)
      refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la importación.')
    } finally {
      setGuardando(false)
    }
  }

  function limpiar() {
    setResultado(null)
    setNombreArchivo(null)
    setError(null)
    setGuardadoOk(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const fincasConPresupuesto = [...new Set(filas.map((f) => f.finca))].filter((f) => f !== 'TOTAL').sort((a, b) => posicionFinca(a) - posicionFinca(b))
  const filasVista = filas.filter((f) => f.finca === fincaVista)
  const filasOrdenadas = [...filasVista].sort((a, b) => a.anio * 100 + a.semana - (b.anio * 100 + b.semana))

  return (
    <div>
      <p className="mb-4 text-sm text-gray-500">
        Presupuesto semanal de racimos a cosechar y de cajas de 18,6/20kg, del grupo y por finca (según las hojas del
        mismo Excel). Alimenta las tarjetas "Cumplimiento embolse" y "Cumplimiento cajas 20kg" de Inicio, incluyendo
        el filtro por finca.
      </p>

      {escritura && (
        <>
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
              className={`mb-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                arrastrando ? 'border-banex-500 bg-banex-50' : 'border-gray-300 bg-white hover:border-banex-300 hover:bg-banex-50/40'
              }`}
            >
              <span className="mb-2 text-3xl">📥</span>
              <p className="text-sm font-medium text-gray-700">
                {procesando ? 'Leyendo archivo...' : 'Arrastra el Excel de presupuesto (.xlsx) aquí, o haz clic para elegirlo'}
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

          {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

          {resultado && !guardadoOk && (
            <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
              <SectionHeading>Vista previa — {nombreArchivo}</SectionHeading>
              <p className="mb-3 text-sm text-gray-600">
                {resultado.semanasRacimos} semanas de racimos ({FORMATO_PRESUPUESTO.format(resultado.totalRacimos)} racimos) y{' '}
                {resultado.semanasCajas} semanas de cajas ({FORMATO_PRESUPUESTO.format(resultado.totalCajas)} cajas). Revisa
                que los números cuadren antes de confirmar.
              </p>
              <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-100">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50 text-left text-gray-500">
                      <th className="px-3 py-2 font-medium">Año</th>
                      <th className="px-2 py-2 font-medium">Semana</th>
                      <th className="px-2 py-2 text-right font-medium">Racimos ppto</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas ppto</th>
                      <th className="px-2 py-2 text-right font-medium">Cajas/ha ppto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultado.filas.map((f) => (
                      <tr key={`${f.anio}-${f.semana}`} className="border-b border-gray-100">
                        <td className="px-3 py-1.5 text-gray-900">{f.anio}</td>
                        <td className="px-2 py-1.5 text-gray-900">{f.semana}</td>
                        <td className="px-2 py-1.5 text-right text-gray-700">{f.racimos !== null ? FORMATO_PRESUPUESTO.format(f.racimos) : '—'}</td>
                        <td className="px-2 py-1.5 text-right text-gray-700">{f.cajas !== null ? FORMATO_PRESUPUESTO.format(f.cajas) : '—'}</td>
                        <td className="px-2 py-1.5 text-right text-gray-700">{f.cajasHa !== null ? FORMATO_PRESUPUESTO.format(f.cajasHa) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="mt-3 text-sm text-gray-600">
                Fincas reconocidas en este archivo ({resultado.porFinca.length} de {resultado.porFinca.length + resultado.fincasOmitidas.length}
                ): {resultado.porFinca.map((f) => f.finca).join(', ') || '—'}.
              </p>
              {resultado.fincasOmitidas.length > 0 && (
                <p className="mt-1 text-sm text-amber-700">
                  Sin hoja propia en este archivo (quedan sin presupuesto por finca): {resultado.fincasOmitidas.join(', ')}.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={confirmarImportacion}
                  disabled={guardando}
                  className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : 'Confirmar e importar'}
                </button>
                <button
                  onClick={limpiar}
                  disabled={guardando}
                  className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {guardadoOk && (
            <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4">
              <p className="text-sm font-medium text-green-800">
                ✅ Presupuesto guardado. Las tarjetas de Inicio ya lo usan.
              </p>
              <button
                onClick={limpiar}
                className="mt-3 rounded-lg border border-green-300 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
              >
                Importar otro archivo
              </button>
            </div>
          )}
        </>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading>Presupuesto guardado ({filasVista.length} semanas)</SectionHeading>
          {fincasConPresupuesto.length > 0 && (
            <select
              value={fincaVista}
              onChange={(e) => setFincaVista(e.target.value)}
              className="rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-700"
            >
              <option value="TOTAL">Total del grupo</option>
              {fincasConPresupuesto.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}
        </div>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : filasVista.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Todavía no se ha importado ningún presupuesto para {fincaVista === 'TOTAL' ? 'el grupo' : fincaVista}.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Año</th>
                  <th className="py-2 pr-3 font-medium">Semana</th>
                  <th className="py-2 pr-3 text-right font-medium">Racimos ppto</th>
                  <th className="py-2 pr-3 text-right font-medium">Cajas ppto</th>
                  <th className="py-2 pr-3 text-right font-medium">Cajas/ha ppto</th>
                </tr>
              </thead>
              <tbody>
                {filasOrdenadas.map((f) => (
                  <tr key={`${f.anio}-${f.semana}`} className="border-b border-gray-100">
                    <td className="py-1.5 pr-3 text-gray-900">{f.anio}</td>
                    <td className="py-1.5 pr-3 text-gray-900">{f.semana}</td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.racimos_presupuestados !== null ? FORMATO_PRESUPUESTO.format(f.racimos_presupuestados) : '—'}
                    </td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.cajas_20kg_presupuestadas !== null ? FORMATO_PRESUPUESTO.format(f.cajas_20kg_presupuestadas) : '—'}
                    </td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.cajas_ha_presupuestadas !== null ? FORMATO_PRESUPUESTO.format(f.cajas_ha_presupuestadas) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function RechazosTab() {
  const { perfil } = usePerfil()
  const escritura = puedeEscribir(perfil)
  const { session } = useAuth()
  const { filas, loading, refetch } = useRechazosSemana()
  const { fincas } = useFincas()

  const [arrastrando, setArrastrando] = useState(false)
  const [procesando, setProcesando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoImportacionRechazos | null>(null)
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [guardadoOk, setGuardadoOk] = useState(false)
  const [fincaVista, setFincaVista] = useState('TOTAL')
  const inputRef = useRef<HTMLInputElement>(null)

  async function procesarArchivo(file: File) {
    setError(null)
    setResultado(null)
    setGuardadoOk(false)
    setNombreArchivo(file.name)

    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setError('Ese archivo no es .xlsx. Ábrelo en Excel y usa Archivo → Guardar como → "Libro de Excel (*.xlsx)", y sube ese archivo.')
      return
    }

    setProcesando(true)
    try {
      const workbook = await leerLibroExcelRechazos(file)
      setResultado(procesarLibroRechazos(workbook, fincas.map((f) => f.nombre)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo leer el archivo. ¿Seguro que tiene una hoja "BD Producción Diaria"?')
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
      await guardarImportacionRechazos(supabase, resultado, userId)
      try {
        localStorage.removeItem('approban_cache_rechazos_semana_v2')
      } catch {
        // localStorage no disponible: sin caché que limpiar, sin consecuencia.
      }
      setGuardadoOk(true)
      refetch()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la importación.')
    } finally {
      setGuardando(false)
    }
  }

  function limpiar() {
    setResultado(null)
    setNombreArchivo(null)
    setError(null)
    setGuardadoOk(false)
    if (inputRef.current) inputRef.current.value = ''
  }

  const fincasConRechazo = [...new Set(filas.map((f) => f.finca))].filter((f) => f !== 'TOTAL').sort((a, b) => posicionFinca(a) - posicionFinca(b))
  const filasVista = filas.filter((f) => f.finca === fincaVista)
  const filasOrdenadas = [...filasVista].sort((a, b) => a.anio * 100 + a.semana - (b.anio * 100 + b.semana))

  return (
    <div>
      <p className="mb-4 text-sm text-gray-500">
        Rechazo semanal por calidad y por manejo, del grupo y por finca, importado desde la hoja "BD Producción Diaria"
        del Excel de producción diaria. Alimenta las tarjetas "Rechazo por calidad", "Rechazo por manejo" y "Cajas
        exportadas" de Inicio.
      </p>

      {escritura && (
        <>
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
              className={`mb-6 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
                arrastrando ? 'border-banex-500 bg-banex-50' : 'border-gray-300 bg-white hover:border-banex-300 hover:bg-banex-50/40'
              }`}
            >
              <span className="mb-2 text-3xl">📥</span>
              <p className="text-sm font-medium text-gray-700">
                {procesando ? 'Leyendo archivo...' : 'Arrastra el Excel de producción diaria (.xlsx) aquí, o haz clic para elegirlo'}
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

          {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

          {resultado && !guardadoOk && (
            <div className="mb-6 rounded-xl border border-gray-100 bg-white shadow-sm p-4">
              <SectionHeading>Vista previa — {nombreArchivo}</SectionHeading>
              <p className="mb-3 text-sm text-gray-600">
                {resultado.semanas} semanas con datos: {FORMATO_PRESUPUESTO.format(resultado.totalRechazoCalidad)} cajas rechazadas por
                calidad y {FORMATO_PRESUPUESTO.format(resultado.totalRechazoManejo)} cajas de manejo en todo el grupo. Revisa que los
                números cuadren antes de confirmar.
              </p>
              {resultado.fincasOmitidas.length > 0 && (
                <p className="mb-3 text-sm text-amber-700">
                  Nombres de finca en el archivo que no calzan con el catálogo (solo se sumaron al total del grupo, no a
                  ninguna finca): {resultado.fincasOmitidas.join(', ')}.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={confirmarImportacion}
                  disabled={guardando}
                  className="rounded-lg bg-banex-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-banex-700 disabled:opacity-50"
                >
                  {guardando ? 'Guardando...' : 'Confirmar e importar'}
                </button>
                <button
                  onClick={limpiar}
                  disabled={guardando}
                  className="rounded-lg border border-gray-200 bg-white px-5 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {guardadoOk && (
            <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4">
              <p className="text-sm font-medium text-green-800">✅ Rechazo guardado. Las tarjetas de Inicio ya lo usan.</p>
              <button
                onClick={limpiar}
                className="mt-3 rounded-lg border border-green-300 bg-white px-4 py-2 text-sm font-medium text-green-700 transition-colors hover:bg-green-100"
              >
                Importar otro archivo
              </button>
            </div>
          )}
        </>
      )}

      <div className="rounded-xl border border-gray-100 bg-white shadow-sm p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionHeading>Rechazo guardado ({filasVista.length} semanas)</SectionHeading>
          {fincasConRechazo.length > 0 && (
            <select
              value={fincaVista}
              onChange={(e) => setFincaVista(e.target.value)}
              className="rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-700"
            >
              <option value="TOTAL">Total del grupo</option>
              {fincasConRechazo.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}
        </div>
        {loading ? (
          <p className="py-8 text-center text-sm text-gray-500">Cargando...</p>
        ) : filasVista.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            Todavía no se ha importado ningún rechazo para {fincaVista === 'TOTAL' ? 'el grupo' : fincaVista}.
          </p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-left text-gray-500">
                  <th className="py-2 pr-3 font-medium">Año</th>
                  <th className="py-2 pr-3 font-medium">Semana</th>
                  <th className="py-2 pr-3 text-right font-medium">Rechazo calidad</th>
                  <th className="py-2 pr-3 text-right font-medium">Rechazo manejo</th>
                  <th className="py-2 pr-3 text-right font-medium">Rechazo cajas 20kg</th>
                </tr>
              </thead>
              <tbody>
                {filasOrdenadas.map((f) => (
                  <tr key={`${f.anio}-${f.semana}`} className="border-b border-gray-100">
                    <td className="py-1.5 pr-3 text-gray-900">{f.anio}</td>
                    <td className="py-1.5 pr-3 text-gray-900">{f.semana}</td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.cajas_rechazadas_calidad !== null ? FORMATO_PRESUPUESTO.format(f.cajas_rechazadas_calidad) : '—'}
                    </td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.cajas_rechazadas_manejo !== null ? FORMATO_PRESUPUESTO.format(f.cajas_rechazadas_manejo) : '—'}
                    </td>
                    <td className="py-1.5 pr-3 text-right text-gray-700">
                      {f.cajas_20kg_rechazadas !== null ? FORMATO_PRESUPUESTO.format(f.cajas_20kg_rechazadas) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

const FORMATO_PRESUPUESTO = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })

function SelectorFincas({
  fincas,
  seleccionadas,
  onChange,
}: {
  fincas: Finca[]
  seleccionadas: string[]
  onChange: (fincas: string[]) => void
}) {
  function toggle(nombre: string) {
    onChange(seleccionadas.includes(nombre) ? seleccionadas.filter((f) => f !== nombre) : [...seleccionadas, nombre])
  }

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded-lg border border-gray-200 bg-white p-3 sm:grid-cols-3 lg:grid-cols-4">
      {fincas.map((f) => (
        <label key={f.nombre} className="flex items-center gap-1.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={seleccionadas.includes(f.nombre)}
            onChange={() => toggle(f.nombre)}
            className="h-4 w-4 rounded border-gray-300 text-banex-600 focus:ring-banex-500/40"
          />
          {f.nombre}
        </label>
      ))}
    </div>
  )
}

const inputClass =
  'w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 focus:border-banex-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-banex-500/20'

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  )
}
