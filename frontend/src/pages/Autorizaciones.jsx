import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, ShieldCheck, X } from 'lucide-react';
import { useAutorizaciones } from '../contexts/AutorizacionesContext';
import { useDialogo } from '../contexts/DialogoContext';
import { autorizacionesAPI, mensajeDeError } from '../services/api';
import { formatearFecha } from '../utils/formato';
import HistorialAutorizaciones from '../components/autorizacion/HistorialAutorizaciones';

const hora = f => formatearFecha(f, true).split(' ').pop();

function Solicitud({ s, alResolver }) {
  const { pedirTexto } = useDialogo();
  const [pin, setPin] = useState('');
  const [enviando, setEnviando] = useState(false);

  const aprobar = async e => {
    e.preventDefault();
    setEnviando(true);
    try {
      await autorizacionesAPI.aprobar(s.id, pin);
      toast.success('Autorizada');
      alResolver();
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudo autorizar'));
      setPin('');
    } finally {
      setEnviando(false);
    }
  };

  const rechazar = async () => {
    const motivo = await pedirTexto('¿Por qué la rechazas? (opcional)', { minimo: 0, maximo: 200 });
    if (motivo === null) return;
    setEnviando(true);
    try {
      await autorizacionesAPI.rechazar(s.id, motivo.trim() || undefined);
      toast.success('Rechazada');
      alResolver();
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudo rechazar'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <li className="rounded-xl border border-amber-200 bg-white p-4 space-y-3 shadow-sm">
      <div className="space-y-1">
        <p className="font-semibold">{s.titulo}</p>
        <p className="text-sm text-slate-600">
          {s.sucursalNombre || 'Sucursal'} · pide {s.solicitanteNombre} · {hora(s.creada)} (vence {hora(s.vence)})
        </p>
        <ul className="text-sm list-disc pl-5 text-slate-800">
          {s.detalle.map((d, i) => <li key={i}>{d}</li>)}
        </ul>
      </div>
      <form onSubmit={aprobar} className="flex flex-wrap items-center gap-2">
        <input
          type="password" inputMode="numeric" autoComplete="one-time-code" data-1p-ignore data-lpignore="true" required placeholder="Tu PIN" aria-label={`Tu PIN para autorizar: ${s.titulo}`}
          value={pin} onChange={e => setPin(e.target.value)} disabled={enviando}
          className="w-28 rounded-lg border border-slate-300 px-3 py-2"
        />
        <button type="submit" disabled={enviando || !pin} className="flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
          <Check size={16} aria-hidden="true" /> Autorizar
        </button>
        <button type="button" onClick={rechazar} disabled={enviando} className="flex items-center gap-1 rounded-lg border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">
          <X size={16} aria-hidden="true" /> Rechazar
        </button>
      </form>
    </li>
  );
}

// Lo que cajeros y almacén piden al dueño cuando él no está en la sucursal
export default function Autorizaciones() {
  const { pendientes, recargar, setRapido } = useAutorizaciones();
  const [vista, setVista] = useState('pendientes');

  useEffect(() => {
    setRapido(true);
    recargar();
    return () => setRapido(false);
  }, [setRapido, recargar]);

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="flex items-center gap-2 text-xl font-semibold"><ShieldCheck aria-hidden="true" /> Autorizaciones</h1>
      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {[['pendientes', `Pendientes${pendientes.length ? ` (${pendientes.length})` : ''}`], ['historial', 'Historial']].map(([k, texto]) => (
          <button
            key={k} type="button" role="tab" aria-selected={vista === k} onClick={() => setVista(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${vista === k ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {texto}
          </button>
        ))}
      </div>
      {vista === 'historial' ? <HistorialAutorizaciones /> : (
      <>
      <p className="text-sm text-slate-600">
        Lo que te piden desde las sucursales cuando no estás. Revisa los datos y autoriza con tu PIN; cada autorización sirve una
        sola vez y solo para esa operación.
      </p>
      {pendientes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">No hay solicitudes esperando.</p>
      ) : (
        <ul className="space-y-3">
          {pendientes.map(s => <Solicitud key={s.id} s={s} alResolver={recargar} />)}
        </ul>
      )}
      </>
      )}
    </div>
  );
}
