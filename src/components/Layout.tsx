import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { usePerfil } from '../lib/usePerfil'
import { useColaSincronizacion } from '../lib/useColaSincronizacion'
import { BANEX_LOGO_URL } from '../lib/logo'
import TextSizeControl from './TextSizeControl'
import DetallePendientes from './DetallePendientes'

export const navItems = [
  { to: '/', label: 'Inicio', icon: '🏠', end: true },
  { to: '/registrar', label: 'Registrar', icon: '📝' },
  { to: '/evaluaciones', label: 'Evaluación de labores', icon: '✅' },
  { to: '/registro-lluvia', label: 'Registro de lluvia', icon: '🌧️' },
  { to: '/plan', label: 'Plan', icon: '🎯' },
  { to: '/plan-general', label: 'Plan general', icon: '📊' },
  { to: '/transporte', label: 'Transporte', icon: '🚚' },
  { to: '/flete-falso', label: 'Flete falso', icon: '🧮' },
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
  { to: '/novedades', label: 'Reporte de novedades', icon: '🚩' },
  { to: '/planos', label: 'Planos', icon: '🗺️' },
  { to: '/catalogo', label: 'Catálogo', icon: '⚙️' },
]

// "Inicio" (la landing gerencial) es exclusiva de admin/admin_lectura: el
// operador sigue entrando directo a Registrar, como siempre, y no necesita
// esta pantalla.
export const SOLO_ADMIN = ['/', '/catalogo', '/plan-general', '/recobro', '/escalera-produccion', '/novedades', '/flete-falso', '/planos']
// El admin_lectura ve todo lo que ve un admin, salvo los menús que solo
// sirven para capturar datos (no muestran información si no se puede
// guardar nada).
export const SOLO_ESCRITURA = ['/registrar', '/registro-embolse', '/registro-repique', '/control-barcadilla']
const CLAVE_EXPANDIDO = 'approban_menu_expandido'

export function itemsVisibles(rol: string | undefined) {
  let items = navItems
  if (rol === 'operador') items = items.filter((item) => !SOLO_ADMIN.includes(item.to))
  if (rol === 'admin_lectura') items = items.filter((item) => !SOLO_ESCRITURA.includes(item.to))
  return items
}

// Compartido con HomePage (el "← Accesos rápidos" de una carpeta abierta usa
// el mismo criterio de "atrás" que el botón "Regresar" del Layout).
export function useRegresar() {
  const location = useLocation()
  const navigate = useNavigate()

  // `location.key` es 'default' solo en la primera entrada de la pestaña
  // (recarga o link directo): ahí no hay una pantalla anterior de la app a
  // la cual volver, así que se manda a Inicio en vez de navigate(-1) (que
  // sacaría de la aplicación hacia donde sea que estuviera el navegador
  // antes de abrirla).
  return () => {
    if (location.key !== 'default') {
      navigate(-1)
    } else {
      navigate('/')
    }
  }
}

export default function Layout() {
  const { perfil } = usePerfil()
  // El rol se "pega" una vez conocido: al volver de otra app/ventana,
  // Supabase a veces dispara un instante de sesión nula antes de confirmar
  // la de siempre (reintento de refresco de token), y en ese instante
  // `perfil` queda en null — sin esto, admin/admin_lectura veían aparecer y
  // desaparecer el menú lateral cada vez que volvían a la pestaña.
  const [rolConocido, setRolConocido] = useState(perfil?.rol)
  useEffect(() => {
    if (perfil?.rol) setRolConocido(perfil.rol)
  }, [perfil?.rol])
  const esAdmin = rolConocido === 'admin' || rolConocido === 'admin_lectura'
  const items = itemsVisibles(perfil?.rol)
  const { pendientes, sincronizando, sincronizarAhora } = useColaSincronizacion()
  const location = useLocation()
  const regresar = useRegresar()
  const esInicio = location.pathname === '/'

  // El operador sigue con el menú lateral de siempre (entra directo a
  // Registrar, no pasa por Inicio). Para admin/admin_lectura ya no hay menú
  // lateral en ningún lado: en su lugar, cada pantalla distinta de Inicio
  // muestra un botón "Regresar".
  const muestraSidebar = !esAdmin && !esInicio
  const muestraRegresar = esAdmin && !esInicio

  // En escritorio se recuerda si el menú queda expandido (con etiquetas) o
  // reducido a solo íconos; en celular siempre arranca cerrado (el ancho de
  // pantalla no alcanza para dejarlo abierto encima del contenido).
  const [expandido, setExpandido] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_EXPANDIDO) !== 'false'
    } catch {
      return true
    }
  })
  const [abiertoMovil, setAbiertoMovil] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_EXPANDIDO, String(expandido))
    } catch {
      // localStorage no disponible: no se recuerda la preferencia, sin más consecuencia.
    }
  }, [expandido])

  function alternarMenu() {
    setExpandido((v) => !v)
    setAbiertoMovil((v) => !v)
  }

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 border-b border-banex-800 bg-gradient-to-r from-banex-700 via-banex-700 to-banex-800 shadow-md">
        <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Dos botones (uno por tamaño de pantalla) en vez de uno solo con
                una condición combinada: así cada uno refleja únicamente su
                propio estado (el menú se abre distinto en celular que en
                escritorio) sin tener que detectar el ancho de pantalla en JS. */}
            {muestraSidebar && (
              <>
                <button
                  type="button"
                  onClick={alternarMenu}
                  aria-label={abiertoMovil ? 'Contraer menú' : 'Expandir menú'}
                  aria-expanded={abiertoMovil}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-banex-50 transition-colors hover:bg-black/20 sm:hidden"
                >
                  <span className={`inline-block text-sm transition-transform duration-200 ${abiertoMovil ? '' : 'rotate-180'}`}>◀</span>
                </button>
                <button
                  type="button"
                  onClick={alternarMenu}
                  aria-label={expandido ? 'Contraer menú' : 'Expandir menú'}
                  aria-expanded={expandido}
                  className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/10 text-banex-50 transition-colors hover:bg-black/20 sm:flex"
                >
                  <span className={`inline-block text-sm transition-transform duration-200 ${expandido ? '' : 'rotate-180'}`}>◀</span>
                </button>
              </>
            )}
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

      <div className="flex items-stretch">
        {muestraSidebar && abiertoMovil && (
          <div
            onClick={() => setAbiertoMovil(false)}
            aria-hidden="true"
            className="fixed inset-0 z-10 bg-black/40 sm:hidden"
          />
        )}

        {muestraSidebar && (
          <aside
            className={`fixed top-[57px] bottom-0 left-0 z-20 w-64 transform border-r border-gray-200 bg-white transition-transform duration-200 sm:static sm:z-0 sm:top-auto sm:bottom-auto sm:shrink-0 sm:translate-x-0 sm:transition-[width] ${
              abiertoMovil ? 'translate-x-0 shadow-xl' : '-translate-x-full'
            } ${expandido ? 'sm:w-60' : 'sm:w-14'}`}
          >
            <nav className="flex h-full flex-col overflow-y-auto py-3">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  title={item.label}
                  onClick={() => setAbiertoMovil(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'border-r-2 border-banex-600 bg-banex-50 text-banex-800'
                        : 'border-r-2 border-transparent text-gray-600 hover:bg-gray-50'
                    }`
                  }
                >
                  <span className="shrink-0 text-base">{item.icon}</span>
                  <span className={expandido ? 'inline' : 'sm:hidden'}>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </aside>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <div className="mx-auto max-w-6xl">
            {muestraRegresar && (
              <button
                type="button"
                onClick={regresar}
                className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-banex-700 shadow-sm transition-colors hover:border-banex-300 hover:bg-banex-50 hover:text-banex-900"
              >
                ← Regresar
              </button>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
