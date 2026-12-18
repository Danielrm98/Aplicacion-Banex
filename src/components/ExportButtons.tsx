import { useState } from 'react'
import { exportBanasanToExcel, exportFilaCompletaToExcel, exportToPdf } from '../lib/exportUtils'
import { filaCompleta, flattenItems, resumenPorDiaFinca } from '../lib/aggregations'
import { useVentasCanastillas } from '../lib/useVentasCanastillas'
import { useFincas } from '../lib/useFincas'
import { usePerfil } from '../lib/usePerfil'
import { traerTodasLasProducciones } from '../lib/useProducciones'
import type { Produccion } from '../types/produccion'

export default function ExportButtons({ registros }: { registros: Produccion[] }) {
  const [exporting, setExporting] = useState(false)
  const [avisoDesactualizado, setAvisoDesactualizado] = useState(false)
  const disabled = exporting || registros.length === 0

  const { ventas } = useVentasCanastillas({})
  const { fincas } = useFincas()
  const { perfil } = usePerfil()
  const esAdmin = perfil?.rol === 'admin'

  // Lo que se ve en pantalla (`registros`) puede venir de una copia local
  // guardada hace rato si la consulta de la página se quedó sin tiempo (ver
  // `stale` en useProducciones) — exportar justo eso podía dejar fuera lo
  // más reciente (p. ej. una semana ya registrada en otro celular) sin
  // ningún aviso. Como exportar es una acción puntual del operario (no una
  // carga de pantalla), acá sí vale la pena esperar lo que haga falta por
  // una copia fresca y completa en vez de conformarse con un límite de
  // tiempo corto; solo si de verdad falla (sin señal) se cae a lo ya
  // visible en pantalla, avisando que puede faltar lo más reciente.
  async function datosParaExportar(): Promise<Produccion[]> {
    try {
      return await traerTodasLasProducciones({})
    } catch {
      setAvisoDesactualizado(true)
      return registros
    }
  }

  async function handleExcel() {
    setExporting(true)
    setAvisoDesactualizado(false)
    try {
      const datos = await datosParaExportar()
      await exportFilaCompletaToExcel(filaCompleta(datos), resumenPorDiaFinca(datos), datos, ventas)
    } finally {
      setExporting(false)
    }
  }

  async function handlePdf() {
    setExporting(true)
    setAvisoDesactualizado(false)
    try {
      const datos = await datosParaExportar()
      exportToPdf(flattenItems(datos))
    } finally {
      setExporting(false)
    }
  }

  async function handleBanasan() {
    setExporting(true)
    setAvisoDesactualizado(false)
    try {
      const datos = await datosParaExportar()
      await exportBanasanToExcel(datos, fincas)
    } finally {
      setExporting(false)
    }
  }

  const claseBoton =
    'rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-700 disabled:opacity-50 disabled:hover:border-gray-200 disabled:hover:bg-white disabled:hover:text-gray-700'

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        <button onClick={handleExcel} disabled={disabled} className={claseBoton}>
          {exporting ? 'Preparando...' : 'Exportar Excel'}
        </button>
        <button onClick={handlePdf} disabled={disabled} className={claseBoton}>
          {exporting ? 'Preparando...' : 'Exportar PDF'}
        </button>
        {esAdmin && (
          <button onClick={handleBanasan} disabled={disabled} className={claseBoton}>
            {exporting ? 'Preparando...' : 'EXCEL BANASAN'}
          </button>
        )}
      </div>
      {avisoDesactualizado && (
        <p className="max-w-[260px] text-xs text-amber-600">
          No se pudo traer una copia actualizada (sin señal): este archivo puede no traer lo más reciente.
        </p>
      )}
    </div>
  )
}
