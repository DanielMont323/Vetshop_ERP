import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarRange } from 'lucide-react';
import toast from 'react-hot-toast';
import { comprasAPI, mensajeDeError } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { NOMBRES_CATEGORIA, baseATexto, cantidadABase, formatearDinero } from '../utils/formato';
import PedidoFormulario from '../components/compras/PedidoFormulario';
import TablaVentaSemanal from '../components/compras/TablaVentaSemanal';
import CompararTiendas from '../components/compras/CompararTiendas';

const control = 'ml-2 rounded-lg border border-slate-300 px-2 py-1';

// Venta por semana: cuánto se vende de cada producto cada semana en la sucursal (para pedir con precisión)
// y, para quien ve varias sucursales, el comparativo entre tiendas.
export default function VentaSemanal() {
  const { usuario, sucursalActiva } = useAuth();
  const variasTiendas = usuario.rol === 'dueno' || usuario.sucursales.filter(s => s.tipo === 'tienda').length > 1;
  const [vista, setVista] = useState('sucursal');
  const [p, setP] = useState({ semanas: 8, cobertura: 2, categoria: '', soloPorPedir: false });
  const [datos, setDatos] = useState(null);
  const [comparativo, setComparativo] = useState(null);
  const [cantidades, setCantidades] = useState({});
  const [pedido, setPedido] = useState(null);

  const cargar = useCallback(async () => {
    const params = { semanas: p.semanas, categoria: p.categoria || undefined };
    try {
      if (vista === 'comparar') {
        setComparativo((await comprasAPI.compararTiendas(params)).data);
        return;
      }
      if (!sucursalActiva) return;
      const { data } = await comprasAPI.ventaSemanal({ ...params, cobertura: p.cobertura, todos: !p.soloPorPedir });
      setDatos(data);
      setCantidades(Object.fromEntries(data.datos.filter(f => f.sugerido).map(f => [f.producto.id, baseATexto(f.sugerido, f.producto.unidad)])));
    } catch (e) {
      toast.error(mensajeDeError(e, 'No se pudo calcular la venta por semana'));
    }
  }, [p, vista, sucursalActiva]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  // Lo que se va a pedir, agrupado por proveedor habitual
  const porProveedor = useMemo(() => {
    const mapa = new Map();
    for (const f of datos?.datos || []) {
      const cantidad = cantidadABase(cantidades[f.producto.id], f.producto.unidad);
      if (!cantidad || Number.isNaN(cantidad)) continue;
      const clave = f.proveedor?.id || 'sin';
      if (!mapa.has(clave)) mapa.set(clave, { proveedor: f.proveedor, partidas: [] });
      mapa.get(clave).partidas.push({ producto: f.producto.id, sku: f.producto.sku, nombre: f.producto.nombre, unidad: f.producto.unidad, cantidad, costoEstimado: f.ultimoCosto ?? undefined });
    }
    return [...mapa.values()];
  }, [datos, cantidades]);

  const cambiar = (k, v) => setP(x => ({ ...x, [k]: v }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/compras" className="flex items-center gap-1 text-sm text-slate-600"><ArrowLeft size={16} /> Recepción</Link>
        <h2 className="text-lg font-semibold mr-auto flex items-center gap-2"><CalendarRange size={20} aria-hidden="true" /> Venta por semana{vista === 'sucursal' && datos ? ` · ${datos.sucursal.nombre}` : ''}</h2>
        {variasTiendas && (
          <div className="flex rounded-lg border border-slate-300 overflow-hidden text-sm" role="group" aria-label="Vista">
            {[['sucursal', 'Esta sucursal'], ['comparar', 'Comparar tiendas']].map(([v, t]) => (
              <button key={v} type="button" onClick={() => setVista(v)} aria-pressed={vista === v} className={`px-3 py-1.5 ${vista === v ? 'bg-emerald-600 text-white' : 'bg-white hover:bg-slate-50'}`}>{t}</button>
            ))}
          </div>
        )}
      </div>
      {vista === 'sucursal' && !sucursalActiva && <p className="text-sm text-amber-800">Elige una sucursal arriba para ver su venta por semana.</p>}

      <div className="bg-white rounded-xl shadow p-4 flex flex-wrap items-end gap-4 text-sm">
        <label>Últimas
          <select className={control} value={p.semanas} onChange={e => cambiar('semanas', Number(e.target.value))}>
            {[4, 8, 12].map(s => <option key={s} value={s}>{s} semanas</option>)}
          </select>
        </label>
        {vista === 'sucursal' && (
          <label>Pedir para cubrir
            <select className={control} value={p.cobertura} onChange={e => cambiar('cobertura', Number(e.target.value))}>
              {[1, 2, 3, 4, 6, 8].map(s => <option key={s} value={s}>{s} {s === 1 ? 'semana' : 'semanas'}</option>)}
            </select>
          </label>
        )}
        <label>Categoría
          <select className={control} value={p.categoria} onChange={e => cambiar('categoria', e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(NOMBRES_CATEGORIA).filter(([k]) => k !== 'servicio').map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
        </label>
        {vista === 'sucursal' && <label className="flex items-center gap-2"><input type="checkbox" checked={p.soloPorPedir} onChange={e => cambiar('soloPorPedir', e.target.checked)} /> Solo lo que hay que pedir</label>}
      </div>
      <p className="text-xs text-slate-500">
        {vista === 'sucursal'
          ? 'Semanas de lunes a domingo; el promedio no cuenta la semana en curso. «Alcanza» = existencia y lo que viene en camino entre el promedio semanal. Pedir = lo necesario para cubrir las semanas elegidas (o el mínimo del producto), menos lo que hay y lo que viene en camino.'
          : 'Promedio semanal de las semanas completas y existencia de hoy en cada tienda. En rojo: la existencia no alcanza ni una semana.'}
      </p>

      {vista === 'sucursal' && datos && (
        <>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl shadow p-3"><dt className="text-xs text-slate-500">Productos con venta</dt><dd className="text-xl font-semibold">{datos.totales.productos}</dd></div>
            <div className="bg-white rounded-xl shadow p-3"><dt className="text-xs text-slate-500">Por pedir</dt><dd className="text-xl font-semibold">{datos.totales.porPedir}</dd></div>
            <div className="bg-white rounded-xl shadow p-3"><dt className="text-xs text-slate-500">Costo estimado (sin IVA)</dt><dd className="text-xl font-semibold tabular-nums">{formatearDinero(datos.totales.costoEstimado)}</dd></div>
          </dl>
          {porProveedor.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {porProveedor.map(g => (
                <button
                  key={g.proveedor?.id || 'sin'} type="button"
                  onClick={() => setPedido({ proveedor: { id: g.proveedor?.id || '' }, origen: 'sugeridas', partidas: g.partidas })}
                  className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm hover:bg-emerald-700"
                >
                  Crear pedido · {g.proveedor ? g.proveedor.nombre : 'sin proveedor'} ({g.partidas.length})
                </button>
              ))}
            </div>
          )}
          <TablaVentaSemanal datos={datos} cantidades={cantidades} setCantidades={setCantidades} />
        </>
      )}
      {vista === 'comparar' && comparativo && <CompararTiendas datos={comparativo} />}

      {pedido && <PedidoFormulario pedido={pedido} alCerrar={() => setPedido(null)} alGuardar={x => { setPedido(null); toast.success(`Pedido ${x.folio} guardado en Pedidos`); cargar(); }} />}
    </section>
  );
}
