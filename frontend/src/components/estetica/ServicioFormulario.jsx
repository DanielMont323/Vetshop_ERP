import { useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { esteticaAPI, mensajeDeError } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { COMPORTAMIENTOS, ESTADOS_PELO, HALLAZGOS, aFechaHoraLocal } from '../../utils/estetica';
import ElegirMascota from './ElegirMascota';
import SelectorServicios from './SelectorServicios';

const campo = 'mt-1 w-full rounded border border-slate-300 px-2 py-1.5';
const SEMANAS = [2, 3, 4, 6, 8];

// Registrar el servicio de estética (de una cita o sin cita): cómo llegó, qué se le hizo y la próxima cita.
export default function ServicioFormulario({ cita, alCerrar, alGuardar }) {
  const { usuario } = useAuth();
  const [eleccion, setEleccion] = useState(null);
  const [f, setF] = useState({ estadoPelo: '', comportamiento: '', condicion: '', peso: '', observaciones: '', atendio: usuario?.nombre || '', proxima: '' });
  const [servicios, setServicios] = useState(cita?.servicios || []);
  const [hallazgos, setHallazgos] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (k, v) => setF(x => ({ ...x, [k]: v }));
  const mascota = cita?.mascota || eleccion?.mascota;

  const enSemanas = semanas => {
    const base = new Date(Date.now() + semanas * 7 * 86400000);
    cambiar('proxima', `${aFechaHoraLocal(base).slice(0, 10)}T${cita ? aFechaHoraLocal(cita.fechaHora).slice(11) : '10:00'}`);
  };

  const enviar = async e => {
    e.preventDefault();
    if (!mascota) return toast.error('Elige el cliente y la mascota');
    if (servicios.length === 0) return toast.error('Marca al menos un servicio');
    const peso = f.peso === '' ? undefined : Math.round(Number(f.peso) * 1000);
    if (peso !== undefined && (!Number.isFinite(peso) || peso <= 0)) return toast.error('Peso en kg, por ejemplo 12.5');
    setGuardando(true);
    try {
      await esteticaAPI.registrar({
        mascota: mascota.id, cita: cita?.id, servicios, estadoPelo: f.estadoPelo, comportamiento: f.comportamiento, hallazgos,
        condicion: f.condicion.trim() || undefined, peso, observaciones: f.observaciones.trim() || undefined, atendio: f.atendio.trim() || undefined,
        ...(f.proxima && { proximaCita: { fechaHora: f.proxima } })
      });
      toast.success(f.proxima ? 'Servicio registrado y próxima cita agendada' : 'Servicio registrado');
      alGuardar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo registrar'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true">
      <form onSubmit={enviar} className="bg-white rounded-xl shadow-lg w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{cita ? `Atender a ${cita.mascota.nombre} (${cita.cliente.nombre})` : 'Registrar servicio de estética'}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>
        {!cita && <ElegirMascota valor={eleccion} onChange={setEleccion} />}

        <fieldset className="space-y-2">
          <legend className="font-medium">Cómo llegó</legend>
          <div className="grid sm:grid-cols-3 gap-3">
            <label>Pelo
              <select className={campo} value={f.estadoPelo} onChange={e => cambiar('estadoPelo', e.target.value)}>
                <option value="">—</option>{Object.entries(ESTADOS_PELO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
            <label>Comportamiento
              <select className={campo} value={f.comportamiento} onChange={e => cambiar('comportamiento', e.target.value)}>
                <option value="">—</option>{Object.entries(COMPORTAMIENTOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
            <label>Peso (kg)
              <input className={campo} inputMode="decimal" placeholder="Opcional" value={f.peso} onChange={e => cambiar('peso', e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(HALLAZGOS).map(([v, t]) => (
              <label key={v} className="flex items-center gap-1">
                <input type="checkbox" checked={hallazgos.includes(v)} onChange={e => setHallazgos(h => (e.target.checked ? [...h, v] : h.filter(x => x !== v)))} /> {t}
              </label>
            ))}
          </div>
          <textarea className={campo} rows={2} maxLength={500} placeholder="Detalles: dónde los nudos, heridas, cómo se portó…" aria-label="Detalles de cómo llegó" value={f.condicion} onChange={e => cambiar('condicion', e.target.value)} />
        </fieldset>

        <div><p className="mb-1 font-medium">Servicios</p><SelectorServicios valor={servicios} onChange={setServicios} /></div>

        <div className="grid sm:grid-cols-2 gap-3">
          <label>Observaciones
            <input className={campo} maxLength={1000} value={f.observaciones} onChange={e => cambiar('observaciones', e.target.value)} placeholder="Opcional" />
          </label>
          <label>Atendió
            <input className={campo} maxLength={80} value={f.atendio} onChange={e => cambiar('atendio', e.target.value)} />
          </label>
        </div>

        <div>
          <label className="block">Próxima cita
            <input type="datetime-local" className={campo} value={f.proxima} onChange={e => cambiar('proxima', e.target.value)} />
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            {SEMANAS.map(s => <button key={s} type="button" onClick={() => enSemanas(s)} className="rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50">+{s} semanas</button>)}
            {f.proxima && <button type="button" onClick={() => cambiar('proxima', '')} className="text-xs text-slate-500 underline">Sin próxima cita</button>}
          </div>
          <p className="mt-1 text-xs text-slate-500">La próxima cita queda en la agenda y programa el recordatorio de WhatsApp un día antes.</p>
        </div>

        <p className="text-xs text-slate-500">El cobro se hace en la caja con los productos de categoría «Servicio».</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className="rounded-lg border border-slate-300 px-4 py-2">Cancelar</button>
          <button type="submit" disabled={guardando} className="rounded-lg bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-700 disabled:opacity-60">Registrar servicio</button>
        </div>
      </form>
    </div>
  );
}
