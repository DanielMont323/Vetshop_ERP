import { NavLink } from 'react-router-dom';
import { ArrowLeftRight, BadgePercent, BarChart3, Bell, BookUser, Cake, ClipboardList, HandCoins, Landmark, Receipt, Scissors, Thermometer, Settings, ShieldCheck, Boxes, Calculator, FileText, Package, ReceiptText, ShoppingCart, Tags, Truck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

// Secciones del menú según los permisos del usuario
export function useSecciones() {
  const { puede } = useAuth();
  if (!puede('catalogo:ver')) return [];
  return [
    puede('reportes:ver') && ['/reportes', 'Reportes', BarChart3],
    puede('autorizar:cancelacion') && ['/autorizaciones', 'Autorizaciones', ShieldCheck],
    puede('ventas:cobrar') && ['/caja', 'Caja', ShoppingCart],
    puede('corte:capturar_conteo') && ['/corte', 'Turno y corte', Calculator],
    (puede('ventas:ver_todas') || puede('ventas:ver_propias_del_dia')) && ['/ventas', 'Ventas', ReceiptText],
    (puede('clientes:registrar') || puede('clientes:gestionar')) && ['/clientes', 'Clientes', BookUser],
    puede('clientes:registrar') && ['/recordatorios', 'Recordatorios', Bell],
    puede('clientes:registrar') && ['/cumpleanos', 'Cumpleaños', Cake],
    puede('estetica:registrar') && ['/estetica', 'Estética', Scissors],
    (puede('cobranza:ver') || puede('cobranza:registrar_abono')) && ['/cobranza', 'Cobranza', HandCoins],
    puede('facturacion:emitir') && ['/facturas', 'Facturas', Receipt],
    puede('recetas:capturar') && ['/recetas', 'Recetas', FileText],
    puede('existencias:ver') && ['/existencias', 'Existencias', Boxes],
    puede('recepcion:registrar') && ['/compras', 'Recepción', Truck],
    (puede('traspasos:gestionar') || puede('traspasos:recibir')) && ['/traspasos', 'Traspasos', ArrowLeftRight],
    puede('conteo_fisico:capturar') && ['/conteos', 'Conteo', ClipboardList],
    puede('cadena_frio:capturar') && ['/cadena-frio', 'Frío', Thermometer],
    puede('recepcion:registrar') && ['/proveedores', 'Proveedores', Users],
    puede('cuentas_pagar:gestionar') && ['/cuentas-por-pagar', 'Por pagar', Landmark],
    ['/productos', 'Productos', Package],
    ['/listas-precios', 'Precios', Tags],
    ['/promociones', 'Promociones', BadgePercent],
    puede('usuarios:gestionar') && ['/administracion', 'Administración', Settings]
  ].filter(Boolean);
}

// Lista de enlaces; `vertical` para el panel del celular
export default function MenuNavegacion({ vertical = false, alElegir }) {
  const secciones = useSecciones();
  if (secciones.length === 0) return null;
  return (
    <nav className={vertical ? 'flex flex-col gap-1' : 'flex flex-wrap items-center gap-1 text-sm'}>
      {secciones.map(([ruta, texto, Icono]) => (
        <NavLink
          key={ruta}
          to={ruta}
          onClick={alElegir}
          className={({ isActive }) =>
            `flex items-center rounded-lg ${vertical ? 'gap-3 px-3 py-2.5' : 'gap-1 px-2 py-1'} ${isActive ? 'bg-emerald-100 text-emerald-800' : 'text-slate-600 hover:bg-slate-100'}`
          }
        >
          <Icono size={vertical ? 18 : 16} aria-hidden="true" /> {texto}
        </NavLink>
      ))}
    </nav>
  );
}
