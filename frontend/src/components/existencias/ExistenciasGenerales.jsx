import { useCallback, useEffect, useMemo, useState } from 'react';
import { Snowflake } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { existenciasAPI, mensajeDeError } from '../../services/api';
import { NOMBRES_ALERTA, formatearCantidad, formatearFecha } from '../../utils/formato';

// Inventario general (solo dueño): un renglón por producto, una columna por sucursal y el total.
// Se pide sin X-Sucursal (el servidor devuelve todas las sucursales activas) y se agrupa aquí.
// El filtro de alerta se aplica por producto: si una sucursal tiene la alerta, se muestra el producto completo.
export default function ExistenciasGenerales({ q, estado }) {
  const { usuario } = useAuth();
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setFilas((await existenciasAPI.listarTodas({ q: q.trim() || undefined })).data.datos);
    } catch (e) {
      toast.error(mensajeDeError(e, 'No se pudieron cargar las existencias'));
    } finally {
      setCargando(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(cargar, 300);
    return () => clearTimeout(t);
  }, [cargar]);

  // Columnas: las sucursales del usuario (el dueño tiene todas) más cualquiera que venga en los datos
  const sucursales = useMemo(() => {
    const mapa = new Map((usuario?.sucursales || []).map(s => [String(s.id), s.nombre]));
    for (const f of filas) if (!mapa.has(String(f.sucursal.id))) mapa.set(String(f.sucursal.id), f.sucursal.nombre);
    return [...mapa].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [usuario, filas]);

  const productos = useMemo(() => {
    const porProducto = new Map();
    for (const f of filas) {
      const id = String(f.producto.id);
      if (!porProducto.has(id)) porProducto.set(id, { producto: f.producto, porSucursal: {}, total: 0, proximaCaducidad: null, alertas: new Map() });
      const p = porProducto.get(id);
      p.porSucursal[String(f.sucursal.id)] = f;
      p.total += f.existencia;
      if (f.proximaCaducidad && (!p.proximaCaducidad || f.proximaCaducidad < p.proximaCaducidad)) p.proximaCaducidad = f.proximaCaducidad;
      for (const a of f.alertas) {
        if (!p.alertas.has(a)) p.alertas.set(a, []);
        p.alertas.get(a).push(f.sucursal.nombre);
      }
    }
    return [...porProducto.values()].filter(p => !estado || p.alertas.has(estado));
  }, [filas, estado]);

  return (
    <>
      <p className="text-sm text-slate-600">
        Todas las sucursales. Para ver lotes, movimientos o hacer un ajuste, elige una sucursal en «Esta sucursal».
      </p>
      <div className="bg-white rounded-xl shadow overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left">
            <tr>
              <th className="px-3 py-2">Producto</th>
              {sucursales.map(s => <th key={s.id} className="px-3 py-2 text-right whitespace-nowrap">{s.nombre}</th>)}
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Próxima caducidad</th>
              <th className="px-3 py-2">Alertas</th>
            </tr>
          </thead>
          <tbody>
            {productos.map(p => (
              <tr key={p.producto.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <span className="flex items-center gap-2">
                    {p.producto.nombre}
                    {p.producto.requiereRefrigeracion && <Snowflake size={14} className="text-sky-600" aria-label="Refrigeración" />}
                  </span>
                  <span className="text-xs font-mono text-slate-500">{p.producto.sku}</span>
                </td>
                {sucursales.map(s => {
                  const f = p.porSucursal[s.id];
                  return (
                    <td key={s.id} className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${f ? '' : 'text-slate-300'}`}>
                      {f ? formatearCantidad(f.existencia, p.producto.unidad) : '—'}
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right tabular-nums font-semibold whitespace-nowrap">{formatearCantidad(p.total, p.producto.unidad)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{formatearFecha(p.proximaCaducidad)}</td>
                <td className="px-3 py-2">
                  <span className="flex flex-wrap gap-1">
                    {[...p.alertas].map(([a, donde]) => (
                      <span key={a} title={donde.join(', ')} className={`rounded px-2 py-0.5 text-xs ${NOMBRES_ALERTA[a].clase}`}>
                        {NOMBRES_ALERTA[a].texto}{sucursales.length > 1 && ` · ${donde.length === 1 ? donde[0] : `${donde.length} sucursales`}`}
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
            {!cargando && productos.length === 0 && (
              <tr><td colSpan={sucursales.length + 4} className="px-3 py-6 text-center text-slate-500">No hay existencias que coincidan.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
