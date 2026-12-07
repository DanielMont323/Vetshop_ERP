import { useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { expedienteAPI, mensajeDeError } from '../../services/api';
import { MOTIVOS_VISITA } from './motivos';

const campo = 'mt-1 w-full rounded border border-slate-300 px-2 py-1.5';

// Registrar una visita: a qué vino, cómo llegó, peso, observaciones, indicaciones y quién atendió.
export default function VisitaFormulario({ mascota, atendioPorOmision, alCerrar, alGuardar }) {
  const [f, setF] = useState({ motivo: 'revision', condicion: '', peso: '', observaciones: '', indicaciones: '', fechaProbableParto: '', atendio: atendioPorOmision || '' });
  const [guardando, setGuardando] = useState(false);
  const cambiar = (k, v) => setF(x => ({ ...x, [k]: v }));

  const enviar = async e => {
    e.preventDefault();
    const peso = f.peso === '' ? undefined : Math.round(Number(f.peso) * 1000);
    if (peso !== undefined && (!Number.isFinite(peso) || peso <= 0)) return toast.error('Peso en kg, por ejemplo 12.5');
    setGuardando(true);
    try {
      await expedienteAPI.registrarVisita({
        mascota: mascota.id, motivo: f.motivo, peso, condicion: f.condicion.trim() || undefined,
        observaciones: f.observaciones.trim() || undefined, indicaciones: f.indicaciones.trim() || undefined,
        fechaProbableParto: f.motivo === 'gestacion' && f.fechaProbableParto ? f.fechaProbableParto : undefined,
        atendio: f.atendio.trim() || undefined
      });
      toast.success('Visita registrada');
      alGuardar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo registrar la visita'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-medium">Visita de {mascota.nombre} (hoy)</p>
        <button type="button" onClick={alCerrar} aria-label="Cerrar formulario" className="text-slate-500"><X size={18} /></button>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label>A qué vino
          <select className={campo} value={f.motivo} onChange={e => cambiar('motivo', e.target.value)}>
            {Object.entries(MOTIVOS_VISITA).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label>Peso (kg)
          <input className={campo} inputMode="decimal" placeholder="Opcional" value={f.peso} onChange={e => cambiar('peso', e.target.value)} />
        </label>
        <label>Atendió
          <input className={campo} value={f.atendio} onChange={e => cambiar('atendio', e.target.value)} maxLength={80} />
        </label>
      </div>
      {f.motivo === 'gestacion' && (
        <label className="block sm:w-1/3">Fecha probable de parto
          <input type="date" className={campo} value={f.fechaProbableParto} onChange={e => cambiar('fechaProbableParto', e.target.value)} />
        </label>
      )}
      <label className="block">Cómo llegó
        <textarea className={campo} rows={2} maxLength={500} placeholder="Ánimo, pelo, heridas, pulgas, comportamiento…" value={f.condicion} onChange={e => cambiar('condicion', e.target.value)} />
      </label>
      <label className="block">Observaciones
        <textarea className={campo} rows={2} maxLength={1000} value={f.observaciones} onChange={e => cambiar('observaciones', e.target.value)} />
      </label>
      <label className="block">Indicaciones
        <textarea className={campo} rows={2} maxLength={1000} placeholder="Tratamiento, alimento, próxima revisión…" value={f.indicaciones} onChange={e => cambiar('indicaciones', e.target.value)} />
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={guardando} className="rounded-lg bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-700 disabled:opacity-60">Registrar visita</button>
      </div>
    </form>
  );
}
