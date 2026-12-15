import { formatearCantidad, formatearDinero } from '../../utils/formato';

const fechaCorta = ymd => {
  const [, m, d] = ymd.split('-');
  return `${Number(d)}/${Number(m)}`;
};

// Barras chicas con lo vendido en cada semana (la más reciente a la derecha)
function Barras({ valores }) {
  const max = Math.max(...valores, 1);
  return (
    <span className="flex shrink-0 items-end gap-px h-6" aria-hidden="true">
      {valores.map((v, i) => <span key={i} className={`block w-1.5 rounded-sm ${v ? 'bg-emerald-500' : 'bg-slate-200'}`} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />)}
    </span>
  );
}

function Tendencia({ valor }) {
  if (valor === null) return <span className="text-slate-400">—</span>;
  const color = valor > 10 ? 'text-emerald-700' : valor < -10 ? 'text-red-700' : 'text-slate-600';
  return <span className={color}>{valor > 0 ? '+' : ''}{valor}%</span>;
}

// Tabla de la venta por semana de una sucursal, con la cantidad a pedir editable
export default function TablaVentaSemanal({ datos, cantidades, setCantidades }) {
  const n = datos.semanas.length;
  return (
    <div className="bg-white rounded-xl shadow overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left">
          <tr>
            <th className="px-3 py-2">Producto</th>
            {datos.semanas.map(s => <th key={s.desde} className="px-2 py-2 text-right font-normal text-xs text-slate-600 whitespace-nowrap">{fechaCorta(s.desde)}</th>)}
            <th className="px-2 py-2 text-right text-xs whitespace-nowrap">Esta semana</th>
            <th className="px-3 py-2 text-right whitespace-nowrap">Prom./sem.</th>
            <th className="px-3 py-2 text-right">Tendencia</th>
            <th className="px-3 py-2 text-right">Existencia</th>
            <th className="px-3 py-2 text-right whitespace-nowrap">Alcanza</th>
            <th className="px-3 py-2">Pedir</th>
          </tr>
        </thead>
        <tbody>
          {datos.datos.length === 0 && <tr><td colSpan={n + 7} className="px-3 py-6 text-center text-slate-500">Sin ventas en estas semanas.</td></tr>}
          {datos.datos.map(f => {
            const u = f.producto.unidad;
            const poco = f.semanasAlcance !== null && f.semanasAlcance < datos.parametros.cobertura;
            return (
              <tr key={f.producto.id} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <div className="w-56 sm:w-64">
                    <div className="flex items-center gap-2"><Barras valores={f.porSemana} /> <span>{f.producto.nombre}</span></div>
                    <span className="block text-xs text-slate-500">
                      <span className="font-mono">{f.producto.sku}</span>{f.proveedor ? ` · ${f.proveedor.nombre}` : ''}{f.ultimoCosto !== null ? ` · último costo ${formatearDinero(f.ultimoCosto)}` : ''}
                    </span>
                  </div>
                </td>
                {f.porSemana.map((v, i) => <td key={i} className="px-2 py-2 text-right tabular-nums text-slate-700 whitespace-nowrap">{v ? (u === 'kg' ? formatearCantidad(v, u) : v) : <span className="text-slate-300">0</span>}</td>)}
                <td className="px-2 py-2 text-right tabular-nums text-slate-500 whitespace-nowrap">{f.estaSemana ? (u === 'kg' ? formatearCantidad(f.estaSemana, u) : f.estaSemana) : '—'}</td>
                <td className="px-3 py-2 text-right tabular-nums font-medium whitespace-nowrap">{u === 'kg' ? formatearCantidad(Math.round(f.promedio), u) : f.promedio}</td>
                <td className="px-3 py-2 text-right tabular-nums"><Tendencia valor={f.tendencia} /></td>
                <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                  {formatearCantidad(f.existencia, u)}
                  {f.enCamino > 0 && <span className="block text-xs text-sky-700">+{formatearCantidad(f.enCamino, u)} en camino</span>}
                  {f.porCaducar > 0 && <span className="block text-xs text-amber-700">{formatearCantidad(f.porCaducar, u)} por caducar</span>}
                </td>
                <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${poco ? 'text-red-700 font-medium' : ''}`}>{f.semanasAlcance === null ? '—' : `${f.semanasAlcance} sem.`}</td>
                <td className="px-3 py-2 whitespace-nowrap">
                  <input
                    className="w-20 rounded border border-slate-300 px-2 py-1 text-right tabular-nums"
                    inputMode="decimal"
                    aria-label={`Cantidad a pedir de ${f.producto.nombre}`}
                    value={cantidades[f.producto.id] ?? ''}
                    onChange={e => setCantidades(c => ({ ...c, [f.producto.id]: e.target.value }))}
                  />
                  <span className="ml-1 text-xs text-slate-500">{u === 'kg' ? 'kg' : 'pzas'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
