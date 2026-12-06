import { useEffect, useState } from 'react';
import { autorizacionesAPI, mensajeDeError } from '../../services/api';
import { diaLocalDe, formatearFecha, hoyLocal } from '../../utils/formato';

const LIMITE = 30;
export const ESTADOS = {
  usada: { texto: 'Autorizada y usada', clase: 'bg-emerald-100 text-emerald-800' },
  aprobada: { texto: 'Autorizada (sin usar aún)', clase: 'bg-sky-100 text-sky-800' },
  rechazada: { texto: 'Rechazada', clase: 'bg-red-100 text-red-800' },
  pendiente: { texto: 'Esperando respuesta', clase: 'bg-amber-100 text-amber-800' },
  vencida: { texto: 'Vencida sin usar', clase: 'bg-slate-200 text-slate-700' },
  retirada: { texto: 'Retirada por quien la pidió', clase: 'bg-slate-100 text-slate-600' }
};

const haceDias = n => diaLocalDe(Date.now() - n * 86400000);
const hora = f => formatearFecha(f, true).split(' ').pop();

function Renglon({ s }) {
  const e = ESTADOS[s.estado] || { texto: s.estado, clase: 'bg-slate-100' };
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-3 space-y-1 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold">{s.titulo}</p>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${e.clase}`}>{e.texto}</span>
      </div>
      <p className="text-slate-600">
        {formatearFecha(s.creada, true)} · {s.sucursalNombre || 'Sucursal'} · pidió {s.solicitanteNombre}
      </p>
      <p className="text-slate-800">{s.detalle.join(' · ')}</p>
      {s.resueltaPorNombre && (
        <p className="text-slate-600">
          {s.estado === 'rechazada' ? 'Rechazó' : 'Autorizó'} {s.resueltaPorNombre} a las {hora(s.resueltaEn)}
          {s.motivoRechazo ? ` — «${s.motivoRechazo}»` : ''}
          {s.usadaEn ? ` · se usó a las ${hora(s.usadaEn)}` : ''}
        </p>
      )}
    </li>
  );
}

// Registro de lo que se pidió a distancia: quién, qué, cuándo y qué pasó
export default function HistorialAutorizaciones() {
  const [desde, setDesde] = useState(haceDias(6));
  const [hasta, setHasta] = useState(hoyLocal());
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [res, setRes] = useState(null);
  const [lista, setLista] = useState([]);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  useEffect(() => {
    if (!desde || !hasta) return undefined;
    let vigente = true;
    setCargando(true);
    setError('');
    autorizacionesAPI
      .historial({ desde, hasta, estado: estado || undefined, pagina, limite: LIMITE })
      .then(r => {
        if (!vigente) return;
        setRes(r.data);
        setLista(l => (pagina === 1 ? r.data.datos : [...l, ...r.data.datos]));
      })
      .catch(e => vigente && setError(mensajeDeError(e, 'No se pudo cargar el historial')))
      .finally(() => vigente && setCargando(false));
    return () => { vigente = false; };
  }, [desde, hasta, estado, pagina]);

  const resumen = res?.resumen || {};
  const totalRango = Object.values(resumen).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">Desde
          <input type="date" className="rounded-lg border border-slate-300 px-3 py-2" value={desde} max={hasta} onChange={e => { setDesde(e.target.value); setPagina(1); }} />
        </label>
        <label className="flex flex-col gap-1">Hasta
          <input type="date" className="rounded-lg border border-slate-300 px-3 py-2" value={hasta} min={desde} max={hoyLocal()} onChange={e => { setHasta(e.target.value); setPagina(1); }} />
        </label>
      </div>

      <div className="flex flex-wrap gap-1 text-xs" role="group" aria-label="Filtrar por estado">
        {[['', `Todas (${totalRango})`], ...Object.entries(ESTADOS).map(([k, v]) => [k, `${v.texto} (${resumen[k] ?? 0})`])].map(([k, texto]) => (
          <button
            key={k || 'todas'} type="button" onClick={() => { setEstado(k); setPagina(1); }} aria-pressed={estado === k}
            className={`rounded-full border px-3 py-1 ${estado === k ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-medium' : 'border-slate-300 text-slate-600'}`}
          >
            {texto}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!error && res && lista.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">No hay solicitudes en esas fechas.</p>
      )}
      <ul className="space-y-2">
        {lista.map(s => <Renglon key={s.id} s={s} />)}
      </ul>
      {res && lista.length < res.total && (
        <button type="button" onClick={() => setPagina(p => p + 1)} disabled={cargando} className="w-full rounded-lg border border-slate-300 py-2 text-sm disabled:opacity-50">
          {cargando ? 'Cargando…' : `Ver más (${res.total - lista.length})`}
        </button>
      )}
      {cargando && !res && <p className="text-slate-500">Cargando…</p>}
    </div>
  );
}
