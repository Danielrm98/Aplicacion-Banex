import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useColaSincronizacion } from '../lib/useColaSincronizacion'
import { BANEX_LOGO_URL } from '../lib/logo'
import TextSizeControl from './TextSizeControl'
import DetallePendientes from './DetallePendientes'

export const navItems = [
  { to: '/', label: 'Inicio', icon: '🏠', end: true },
  { to: '/registrar', label: 'Registrar', icon: '📝' },
  { to: '/registro-lluvia', label: 'Registro de lluvia', icon: '🌧️' },
  { to: '/plan', label: 'Plan', icon: '🎯' },
  { to: '/plan-general', label: 'Plan general', icon: '📊' },
  { to: '/transporte', label: 'Transporte', icon: '🚚' },
  { to: '/venta-canastillas', label: 'Venta canastillas', icon: '📦' },
  { to: '/registro-embolse', label: 'Registro de embolse', icon: '🧾' },
  { to: '/embolses', label: 'Embolses', icon: '🎗️' },
  { to: '/control-barcadilla', label: 'Control de barcadilla', icon: '🧺' },
  { to: '/registro-repique', label: 'Registro de repique', icon: '✂️' },
  { to: '/repiques', label: 'Repiques', icon: '📉' },
  { to: '/evaluacion-banda', label: 'Evaluación de banda', icon: '🔍' },
  { to: '/perfil-racimo', label: 'Perfil de racimos', icon: '🍌' },
  { to: '/escalera-produccion', label: 'Escalera de producción', icon: '🪜' },
  { to: '/recobro', label: 'Recobro', icon: '💹' },
  { to: '/registros', label: 'Historial', icon: '🗂️' },
  { to: '/reportes', label: 'Reportes', icon: '📈' },
  { to: '/ranking-marcas', label: 'Ranking de marcas', icon: '🏆' },
  { to: '/especificaciones', label: 'Especificaciones', icon: '📄' },
  { to: '/catalogo', label: 'Catálogo', icon: '⚙️' },
]

// "Inicio" (la landing gerencial) es exclusiva de admin/admin_lectura: el
// operador sigue entrando directo a Registrar, como siempre, y no necesita
// esta pantalla.
export const SOLO_ADMIN = ['/', '/catalogo', '/plan-general', '/recobro', '/escalera-produccion']
// El admin_lectura ve todo lo que ve un admin, salvo los menús que solo
// sirven para capturar datos (no muestran información si no se puede
// guardar nada).
export const SOLO_ESCRITURA = ['/registrar', '/registro-embolse', '/registro-repique', '/control-barcadilla']
export function itemsVisibles(rol: string | undefined) {
  let items = navItems
  if (rol === 'operador') items = items.filter((item) => !SOLO_ADMIN.includes(item.to))
  if (rol === 'admin_lectura') items = items.filter((item) => !SOLO_ESCRITURA.includes(item.to))
  return items
}

export default function Layout() {
  const { pendientes, sincronizando, sincronizarAhora } = useColaSincronizacion()
  const location = useLocation()
  const navigate = useNavigate()
  // Ya no hay menú lateral en ninguna ruta: toda la navegación pasa por los
  // accesos rápidos de Inicio y por este botón "Regresar". Inicio mismo no
  // necesita el botón (es la pantalla raíz, no hay "atrás" dentro de la app).
  const esInicio = location.pathname === '/'

  // `location.key` es 'default' solo en la primera entrada de la pestaña
  // (recarga o link directo): ahí no hay una pantalla anterior de la app a
  // la cual volver, así que se manda a Inicio en vez de navigate(-1) (que
  // sacaría de la aplicación hacia donde sea que estuviera el navegador
  // antes de abrirla).
  function regresar() {
    if (location.key !== 'default') {
      navigate(-1)
    } else {
      navigate('/')
    }
  }

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 border-b border-banex-800 bg-gradient-to-r from-banex-700 via-banex-700 to-banex-800 shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <img
              src={BANEX_LOGO_URL}
              alt="BANEX S.A."
              className="h-9 w-9 shrink-0 rounded-md bg-white object-contain p-0.5 sm:h-10 sm:w-10"
            />
            <span className="text-sm font-semibold text-white">ApproBan</span>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <TextSizeControl />
            <button
              onClick={() => supabase.auth.signOut()}
              className="shrink-0 text-xs text-banex-100 hover:text-white sm:text-sm"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>

      {pendientes > 0 && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-800 sm:text-sm">
          📶 {pendientes} registro{pendientes === 1 ? '' : 's'} pendiente{pendientes === 1 ? '' : 's'} de sincronizar
          (sin conexión al guardar).{' '}
          <button
            onClick={sincronizarAhora}
            disabled={sincronizando}
            className="font-medium underline underline-offset-2 hover:text-amber-950 disabled:opacity-60"
          >
            {sincronizando ? 'Sincronizando...' : 'Sincronizar ahora'}
          </button>
          <DetallePendientes />
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <div className="mx-auto max-w-6xl">
          {!esInicio && (
            <button
              type="button"
              onClick={regresar}
              className="mb-4 flex items-center gap-1 text-sm font-medium text-banex-700 hover:text-banex-900"
            >
              ← Regresar
            </button>
          )}
          <Outlet />
        </div>
      </main>
    </div>
  )
}
