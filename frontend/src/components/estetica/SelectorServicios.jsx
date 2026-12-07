import { useState } from 'react';
import { SERVICIOS } from '../../utils/estetica';

// Servicios de estética: atajos frecuentes + uno escrito a mano.
export default function SelectorServicios({ valor, onChange }) {
  const [otro, setOtro] = useState('');
  const alternar = s => onChange(valor.includes(s) ? valor.filter(x => x !== s) : [...valor, s]);
  const agregar = () => {
    const t = otro.trim();
    if (t && !valor.includes(t)) onChange([...valor, t]);
    setOtro('');
  };
  const todos = [...SERVICIOS, ...valor.filter(s => !SERVICIOS.includes(s))];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Servicios">
        {todos.map(s => (
          <button key={s} type="button" aria-pressed={valor.includes(s)} onClick={() => alternar(s)}
            className={`rounded-full border px-3 py-1 text-sm ${valor.includes(s) ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 hover:bg-slate-50'}`}>{s}</button>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="flex-1 rounded border border-slate-300 px-2 py-1 text-sm" placeholder="Otro servicio" aria-label="Otro servicio" maxLength={60} value={otro}
          onChange={e => setOtro(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }} />
        <button type="button" onClick={agregar} className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50">Agregar</button>
      </div>
    </div>
  );
}
