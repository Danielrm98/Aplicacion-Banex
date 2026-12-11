import { Link } from 'react-router-dom'
import { usePerfil } from '../lib/usePerfil'
import { useFincas } from '../lib/useFincas'
import { useColaSincronizacion } from '../lib/useColaSincronizacion'
import { itemsVisibles } from '../components/Layout'
import { getIsoWeek } from '../lib/isoWeek'
import { fechaLocalHoy } from '../lib/fechaLocal'
import { BANEX_LOGO_URL } from '../lib/logo'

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
}

export default function HomePage() {
  const { perfil } = usePerfil()
  const { fincas } = useFincas()
  const { pendientes } = useColaSincronizacion()

  const accesos = itemsVisibles(perfil?.rol).filter((item) => item.to !== '/')
  const fecha = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const semana = getIsoWeek(fechaLocalHoy())
  const nombre = perfil?.nombre ?? perfil?.usuario ?? ''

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
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
            {fincas.length} finca{fincas.length === 1 ? '' : 's'}
          </span>
          {pendientes > 0 ? (
            <span className="rounded-full bg-amber-400/90 px-3 py-1 text-xs font-semibold text-banex-900">
              📶 {pendientes} pendiente{pendientes === 1 ? '' : 's'} de sincronizar
            </span>
          ) : (
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">✓ Todo sincronizado</span>
          )}
        </div>
      </div>

      <div className="mt-8">
        <h2 className="text-lg font-bold text-banex-900">Accesos rápidos</h2>
        <p className="text-sm text-gray-500">Elige qué quieres ver o registrar.</p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accesos.map((item) => (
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
      </div>
    </div>
  )
}
