import { useEffect, useState } from 'react';
import { Truck } from 'lucide-react';
import { ventasAPI } from '../../services/api';

// «Envío a domicilio»: la venta se comisiona a la persona de ventas en línea elegida.
// valor: null (venta normal) o { vendedor, direccion }. Solo aparece si hay personas marcadas de ventas en línea.
export default function EnvioDomicilio({ valor, onChange, cliente }) {
  const [personas, setPersonas] = useState([]);
  useEffect(() => {
    ventasAPI.enLinea().then(r => setPersonas(r.data.datos)).catch(() => setPersonas([]));
  }, []);
  if (!personas.length) return null;

  const activar = si => onChange(si ? { vendedor: personas.length === 1 ? personas[0].id : '', direccion: cliente?.direccion || '' } : null);
  return (
    <div className={`flex flex-wrap items-center gap-2 text-sm ${valor ? 'rounded-lg bg-sky-50 px-2 py-1' : ''}`}>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={Boolean(valor)} onChange={e => activar(e.target.checked)} />
        <Truck size={16} aria-hidden="true" /> Envío a domicilio
      </label>
      {valor && (
        <>
          <select aria-label="Quién atendió la venta en línea" className="rounded-lg border border-slate-300 px-2 py-1.5" value={valor.vendedor} onChange={e => onChange({ ...valor, vendedor: e.target.value })}>
            <option value="">¿Quién la atendió?</option>
            {personas.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
          <input aria-label="Dirección de entrega" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1.5" placeholder="Dirección de entrega" maxLength={300}
            value={valor.direccion} onChange={e => onChange({ ...valor, direccion: e.target.value })} />
        </>
      )}
    </div>
  );
}
