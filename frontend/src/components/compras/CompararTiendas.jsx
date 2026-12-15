import { formatearCantidad } from '../../utils/formato';

const prom = (v, u) => (u === 'kg' ? formatearCantidad(Math.round(v), u) : v);

// Promedio semanal y existencia de cada producto en cada tienda, para ver dónde se vende más y resurtir
export default function CompararTiendas({ datos }) {
  return (
    <div className="bg-white rounded-xl shadow overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="px-3 py-2" rowSpan={2}>Producto</th>
            {datos.tiendas.map(t => <th key={t.id} colSpan={2} className="px-3 py-1 text-center border-l border-slate-200">{t.nombre}</th>)}
            <th className="px-3 py-2 text-right border-l border-slate-200" rowSpan={2}>Prom./sem. total</th>
          </tr>
          <tr className="text-xs text-slate-600">
            {datos.tiendas.map(t => [
              <th key={`${t.id}p`} className="px-3 py-1 text-right font-normal border-l border-slate-200">Prom./sem.</th>,
              <th key={`${t.id}e`} className="px-3 py-1 text-right font-normal">Existencia</th>
            ])}
          </tr>
        </thead>
        <tbody>
          {datos.datos.length === 0 && <tr><td colSpan={datos.tiendas.length * 2 + 2} className="px-3 py-6 text-center text-slate-500">Sin ventas en estas semanas.</td></tr>}
          {datos.datos.map(f => {
            const u = f.producto.unidad;
            return (
              <tr key={f.producto.id} className="border-t border-slate-100">
                <td className="px-3 py-2"><div className="w-56">{f.producto.nombre}<span className="block text-xs text-slate-500 font-mono">{f.producto.sku}</span></div></td>
                {f.porTienda.map((t, i) => {
                  const semanas = t.promedio > 0 ? t.existencia / t.promedio : null;
                  return [
                    <td key={`${i}p`} className="px-3 py-2 text-right tabular-nums border-l border-slate-100">{t.promedio ? prom(t.promedio, u) : <span className="text-slate-300">0</span>}</td>,
                    <td key={`${i}e`} className={`px-3 py-2 text-right tabular-nums ${semanas !== null && semanas < 1 ? 'text-red-700 font-medium' : ''}`} title={semanas !== null ? `Alcanza ${semanas.toFixed(1)} semanas` : undefined}>
                      {formatearCantidad(t.existencia, u)}
                    </td>
                  ];
                })}
                <td className="px-3 py-2 text-right tabular-nums font-medium border-l border-slate-100">{prom(f.promedioTotal, u)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
