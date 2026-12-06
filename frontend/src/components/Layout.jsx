import { Suspense, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { KeyRound, LogOut, Menu, PawPrint, Store, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import MenuNavegacion from './MenuNavegacion';
import CampanaAutorizaciones from './autorizacion/CampanaAutorizaciones';
import CampanaAvisos from './CampanaAvisos';
import { AutorizacionesProvider } from '../contexts/AutorizacionesContext';

const NOMBRES_ROL = {
  cajero: 'Cajero',
  almacen: 'Almacén',
  medico_responsable: 'Médico responsable',
  dueno: 'Dueño'
};

function SelectorSucursal() {
  const { usuario, sucursalActiva, elegirSucursal } = useAuth();
  return (
    <label className="flex items-center gap-2 text-sm min-w-0">
      <Store size={16} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">Sucursal</span>
      <select
        className="rounded-lg border border-slate-300 px-2 py-1 max-w-[9rem] sm:max-w-none"
        value={sucursalActiva || ''}
        onChange={e => elegirSucursal(e.target.value)}
      >
        {usuario.sucursales.length === 0 && <option value="">Sin sucursales</option>}
        {usuario.sucursales.map(s => (
          <option key={s.id} value={s.id}>
            {s.nombre}
          </option>
        ))}
      </select>
    </label>
  );
}

// Panel lateral del celular: secciones, usuario, contraseña y salir
function PanelMovil({ alCerrar }) {
  const { usuario, cerrarSesion } = useAuth();
  useEffect(() => {
    const teclas = e => e.key === 'Escape' && alCerrar();
    document.addEventListener('keydown', teclas);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', teclas);
      document.body.style.overflow = '';
    };
  }, [alCerrar]);

  return (
    <div className="fixed inset-0 z-30 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
      <button type="button" aria-label="Cerrar menú" className="absolute inset-0 bg-slate-900/40" onClick={alCerrar} />
      <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-white shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <span className="flex items-center gap-2 text-emerald-700 font-semibold">
            <PawPrint size={20} aria-hidden="true" /> Huellitas Vetshop
          </span>
          <button type="button" onClick={alCerrar} aria-label="Cerrar menú" className="p-2 -mr-2 rounded-lg text-slate-600 hover:bg-slate-100">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <MenuNavegacion vertical alElegir={alCerrar} />
        </div>
        <div className="border-t border-slate-200 p-3 text-sm space-y-1">
          <p className="px-3 py-1">
            {usuario.nombre} <span className="text-slate-500">· {NOMBRES_ROL[usuario.rol]}</span>
          </p>
          <Link to="/cambiar-password" onClick={alCerrar} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-slate-600 hover:bg-slate-100">
            <KeyRound size={18} aria-hidden="true" /> Contraseña
          </Link>
          <button type="button" onClick={cerrarSesion} className="w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-slate-600 hover:bg-slate-100">
            <LogOut size={18} aria-hidden="true" /> Salir
          </button>
        </div>
      </aside>
    </div>
  );
}

// Marco de las pantallas con sesión: encabezado con usuario, selector de sucursal y salir.
// En celular y tableta (< lg) el menú se abre desde un panel lateral.
export default function Layout() {
  const { usuario, cargando, cerrarSesion } = useAuth();
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setMenuAbierto(false), [pathname]);

  if (cargando) return <p className="p-6 text-slate-500">Cargando…</p>;
  if (!usuario) return <Navigate to="/login" replace />;

  return (
    <AutorizacionesProvider>
    <div className="min-h-screen">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20 lg:static">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3 lg:gap-4">
          <button
            type="button"
            onClick={() => setMenuAbierto(true)}
            aria-label="Abrir menú"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
          >
            <Menu size={22} aria-hidden="true" />
          </button>
          <Link to="/" className="flex items-center gap-2 text-emerald-700 font-semibold min-w-0">
            <PawPrint size={20} aria-hidden="true" className="shrink-0" />
            <span className="truncate">Huellitas Vetshop</span>
          </Link>

          <div className="hidden lg:block">
            <MenuNavegacion />
          </div>

          <div className="ml-auto lg:ml-0 flex items-center gap-1">
            <CampanaAutorizaciones />
            <CampanaAvisos />
            <SelectorSucursal />
          </div>

          <div className="hidden lg:flex ml-auto items-center gap-3 text-sm">
            <span>
              {usuario.nombre} <span className="text-slate-500">· {NOMBRES_ROL[usuario.rol]}</span>
            </span>
            <Link to="/cambiar-password" className="flex items-center gap-1 text-slate-600 hover:text-slate-900">
              <KeyRound size={16} aria-hidden="true" /> Contraseña
            </Link>
            <button type="button" onClick={cerrarSesion} className="flex items-center gap-1 text-slate-600 hover:text-slate-900">
              <LogOut size={16} aria-hidden="true" /> Salir
            </button>
          </div>
        </div>
      </header>
      {menuAbierto && <PanelMovil alCerrar={() => setMenuAbierto(false)} />}
      <main className="max-w-6xl mx-auto p-3 sm:p-4">
        <Suspense fallback={<p className="text-slate-500">Cargando…</p>}>
          <Outlet />
        </Suspense>
      </main>
    </div>
    </AutorizacionesProvider>
  );
}
