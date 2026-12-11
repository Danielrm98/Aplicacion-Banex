import { useRef, useState } from 'react'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabaseClient'
import {
  leerLibroExcelRegistro,
  procesarLibroRegistroHistorico,
  guardarImportacionRegistroHistorico,
  type ResultadoImportacionRegistro,
} from '../lib/importarRegistroHistoricoExcel'
import type { Referencia } from '../types/produccion'
import SectionHeading from './SectionHeading'

// Pestaña "Importar histórico": sube el Excel maestro de siempre ("BD
// Racimos Diario" + "BD Producción Diaria") y rellena producciones/
// produccion_items de todo lo que la app no tenga capturado aún — nunca
// toca una finca+fecha que ya tenga un registro guardado (por eso primero
// trae TODAS las existentes, paginando, antes de procesar el archivo).
async function traerFincaFechaExistentes(): Promise<Set<string>> {
  const claves = new Set<string>()
  const tamanoPagina = 1000
  let desde = 0
  for (;;) {
    const { data, error } = await supabase
      .from('producciones')
      .select('finca, fecha')
      .range(desde, desde + tamanoPagina - 1)
    if (error) throw new Error(`No se pudo leer lo ya registrado: ${error.message}`)
    for (const fila of data ?? []) claves.add(`${fila.finca}|${fila.fecha}`)
    if (!data || data.length < tamanoPagina) break
    desde += tamanoPagina
  }
  return claves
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
  const inputRef = useRef<HTMLInputElement>(null)

  async function procesarArchivo(file: File) {
    setError(null)
    setResultado(null)
    setGuardadoOk(false)
    setProgreso([])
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
      const procesado = procesarLibroRegistroHistorico(workbook, fincasValidas, referenciasValidas, fincaFechaExistentes)
      setResultado(procesado)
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
