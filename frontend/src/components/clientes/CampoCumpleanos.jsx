import { useState } from 'react';

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const pad = n => String(n).padStart(2, '0');
const sel = 'rounded-lg border border-slate-300 px-2 py-2';

// Separa 'MM-DD' o 'AAAA-MM-DD' en { anio, mes, dia }
export function partesCumple(valor) {
  const m = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(valor || '');
  return m ? { anio: m[1] || '', mes: m[2], dia: m[3] } : { anio: '', mes: '', dia: '' };
}

// Cumpleaños del cliente: día y mes; el año es opcional.
// onChange(valor, completo): valor 'MM-DD' / 'AAAA-MM-DD' / '' ; completo = false si falta el día o el mes.
export default function CampoCumpleanos({ valor, onChange }) {
  const [p, setP] = useState(() => partesCumple(valor));

  const cambiar = cambios => {
    const n = { ...p, ...cambios };
    setP(n);
    if (!n.mes && !n.dia) return onChange('', true);
    if (!n.mes || !n.dia) return onChange('', false);
    onChange(`${/^\d{4}$/.test(n.anio) ? `${n.anio}-` : ''}${n.mes}-${n.dia}`, true);
  };

  return (
    <div className="mt-1 flex gap-2">
      <select className={sel} aria-label="Día del cumpleaños" value={p.dia} onChange={e => cambiar({ dia: e.target.value })}>
        <option value="">Día</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={pad(i + 1)}>{i + 1}</option>)}
      </select>
      <select className={`${sel} min-w-0 flex-1`} aria-label="Mes del cumpleaños" value={p.mes} onChange={e => cambiar({ mes: e.target.value })}>
        <option value="">Mes</option>
        {MESES.map((m, i) => <option key={m} value={pad(i + 1)}>{m}</option>)}
      </select>
      <input className={`${sel} w-20`} inputMode="numeric" placeholder="Año" aria-label="Año de nacimiento (opcional)" value={p.anio}
        onChange={e => cambiar({ anio: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
    </div>
  );
}
