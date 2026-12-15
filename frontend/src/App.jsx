import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { DialogoProvider } from './contexts/DialogoContext';
import Layout from './components/Layout';
import Protegida from './components/Protegida';
import Login from './pages/Login';
import CambiarPassword, { MiPin } from './pages/CambiarPassword';
const Administracion = lazy(() => import('./pages/Administracion'));
const Productos = lazy(() => import('./pages/Productos'));
const ListasPrecios = lazy(() => import('./pages/ListasPrecios'));
const Existencias = lazy(() => import('./pages/Existencias'));
const Compras = lazy(() => import('./pages/Compras'));
const Proveedores = lazy(() => import('./pages/Proveedores'));
const Caja = lazy(() => import('./pages/Caja'));
const VentasDia = lazy(() => import('./pages/VentasDia'));
const Recetas = lazy(() => import('./pages/Recetas'));
const Corte = lazy(() => import('./pages/Corte'));
const Traspasos = lazy(() => import('./pages/Traspasos'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Reportes = lazy(() => import('./pages/Reportes'));
const Cobranza = lazy(() => import('./pages/Cobranza'));
const CuentasPorPagar = lazy(() => import('./pages/CuentasPorPagar'));
const Conteos = lazy(() => import('./pages/Conteos'));
const CadenaFrio = lazy(() => import('./pages/CadenaFrio'));
const ComprasSugeridas = lazy(() => import('./pages/ComprasSugeridas'));
const VentaSemanal = lazy(() => import('./pages/VentaSemanal'));
const Metas = lazy(() => import('./pages/Metas'));
const Facturas = lazy(() => import('./pages/Facturas'));
const Autofactura = lazy(() => import('./pages/Autofactura'));
const RecetaPublica = lazy(() => import('./pages/RecetaPublica'));
const CarnetPublico = lazy(() => import('./pages/CarnetPublico'));
const Directorio = lazy(() => import('./pages/Directorio'));
const Promociones = lazy(() => import('./pages/Promociones'));
const Recordatorios = lazy(() => import('./pages/Recordatorios'));
const Cumpleanos = lazy(() => import('./pages/Cumpleanos'));
const Estetica = lazy(() => import('./pages/Estetica'));
const Pedidos = lazy(() => import('./pages/Pedidos'));
const Autorizaciones = lazy(() => import('./pages/Autorizaciones'));
import MiAvance from './components/metas/MiAvance';

// Cada pantalla se descarga hasta que se abre (la app inicial pesa menos y carga más rápido)

function Inicio() {
  const { usuario, sucursalActiva, puede } = useAuth();
  if (puede('reportes:ver')) return <Dashboard />;
  const sucursal = usuario.sucursales.find(s => s.id === sucursalActiva);
  return (
    <section>
      <h2 className="text-lg font-semibold">Hola, {usuario.nombre}</h2>
      <p className="text-slate-600">Trabajando en: {sucursal ? sucursal.nombre : 'ninguna sucursal'}</p>
      {puede('ventas:cobrar') && sucursal && <MiAvance />}
    </section>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DialogoProvider>
      <BrowserRouter>
        <Suspense fallback={<p className="p-6 text-slate-500">Cargando…</p>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/autofactura" element={<Autofactura />} />
          <Route path="/receta/:token" element={<RecetaPublica />} />
          <Route path="/carnet/:token" element={<CarnetPublico />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Inicio />} />
            <Route path="/cambiar-password" element={<><CambiarPassword /><MiPin /></>} />
            <Route path="/administracion" element={<Protegida permisos={['usuarios:gestionar','sucursales:gestionar','clientes:gestionar']}><Administracion /></Protegida>} />
            <Route path="/productos" element={<Productos />} />
            <Route path="/listas-precios" element={<ListasPrecios />} />
            <Route path="/promociones" element={<Promociones />} />
            <Route path="/pedidos" element={<Protegida permisos={['recepcion:registrar']}><Pedidos /></Protegida>} />
            <Route path="/recordatorios" element={<Protegida permisos={['clientes:registrar']}><Recordatorios /></Protegida>} />
            <Route path="/estetica" element={<Protegida permisos={['estetica:registrar']}><Estetica /></Protegida>} />
            <Route path="/cumpleanos" element={<Protegida permisos={['clientes:registrar']}><Cumpleanos /></Protegida>} />
            <Route path="/existencias" element={<Protegida permisos={['existencias:ver']}><Existencias /></Protegida>} />
            <Route path="/compras" element={<Protegida permisos={['recepcion:registrar']}><Compras /></Protegida>} />
            <Route path="/proveedores" element={<Protegida permisos={['recepcion:registrar']}><Proveedores /></Protegida>} />
            <Route path="/caja" element={<Protegida permisos={['ventas:cobrar']}><Caja /></Protegida>} />
            <Route path="/ventas" element={<Protegida permisos={['ventas:ver_todas','ventas:ver_propias_del_dia']}><VentasDia /></Protegida>} />
            <Route path="/recetas" element={<Protegida permisos={['recetas:capturar']}><Recetas /></Protegida>} />
            <Route path="/corte" element={<Protegida permisos={['corte:capturar_conteo','turnos:ver_todos']}><Corte /></Protegida>} />
            <Route path="/traspasos" element={<Protegida permisos={['traspasos:gestionar', 'traspasos:recibir']}><Traspasos /></Protegida>} />
            <Route path="/reportes" element={<Protegida permisos={['reportes:ver']}><Reportes /></Protegida>} />
            <Route path="/cobranza" element={<Protegida permisos={['cobranza:ver','cobranza:registrar_abono']}><Cobranza /></Protegida>} />
            <Route path="/cuentas-por-pagar" element={<Protegida permisos={['cuentas_pagar:gestionar']}><CuentasPorPagar /></Protegida>} />
            <Route path="/conteos" element={<Protegida permisos={['conteo_fisico:capturar']}><Conteos /></Protegida>} />
            <Route path="/cadena-frio" element={<Protegida permisos={['cadena_frio:capturar']}><CadenaFrio /></Protegida>} />
            <Route path="/venta-semanal" element={<Protegida permisos={['recepcion:registrar']}><VentaSemanal /></Protegida>} />
            <Route path="/compras-sugeridas" element={<Protegida permisos={['recepcion:registrar']}><ComprasSugeridas /></Protegida>} />
            <Route path="/metas" element={<Protegida permisos={['reportes:ver']}><Metas /></Protegida>} />
            <Route path="/clientes" element={<Protegida permisos={['clientes:registrar', 'clientes:gestionar']}><Directorio /></Protegida>} />
            <Route path="/autorizaciones" element={<Protegida permisos={['autorizar:cancelacion']}><Autorizaciones /></Protegida>} />
            <Route path="/facturas" element={<Protegida permisos={['facturacion:emitir']}><Facturas /></Protegida>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster position="top-right" />
      </DialogoProvider>
    </AuthProvider>
  );
}
