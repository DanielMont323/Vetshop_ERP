import { useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { esteticaAPI, mensajeDeError } from '../../services/api';
import { aFechaHoraLocal } from '../../utils/estetica';
import ElegirMascota from './ElegirMascota';
import SelectorServicios from './SelectorServicios';

const campo = 'mt-1 w-full rounded border border-slate-300 px-2 py-1.5';

// Agendar una cita nueva o reprogramar una existente (`cita`).
export default function CitaFormulario({ cita, fechaInicial, alCerrar, alGuardar }) {
  const [eleccion, setEleccion] = useState(null);
  const [fechaHora, setFechaHora] = useState(cita ? aFechaHoraLocal(cita.fechaHora) : `${fechaInicial}T10:00`);
  const [servicios, setServicios] = useState(cita?.servicios || []);
  const [notas, setNotas] = useState(cita?.notas || '');
  const [guardando, setGuardando] = useState(false);

  const enviar = async e => {
    e.preventDefault();
    if (!cita && !eleccion?.mascota) return toast.error('Elige el cliente y la mascota');
    setGuardando(true);
    try {
      if (cita) await esteticaAPI.actualizarCita(cita.id, { fechaHora, servicios, notas: notas.trim() });
      else await esteticaAPI.crearCita({ mascota: eleccion.mascota.id, fechaHora, servicios, notas: notas.trim() || undefined });
      toast.success(cita ? 'Cita reprogramada' : 'Cita agendada. Se programó el recordatorio de WhatsApp');
      alGuardar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo guardar la cita'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true">
      <form onSubmit={enviar} className="bg-white rounded-xl shadow-lg w-full max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{cita ? `Reprogramar a ${cita.mascota.nombre}` : 'Nueva cita de estética'}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>
        {!cita && <ElegirMascota valor={eleccion} onChange={setEleccion} />}
        <label className="block">Día y hora
          <input type="datetime-local" className={campo} value={fechaHora} onChange={e => setFechaHora(e.target.value)} required />
        </label>
        <div><p className="mb-1">Servicios</p><SelectorServicios valor={servicios} onChange={setServicios} /></div>
        <label className="block">Notas
          <input className={campo} maxLength={300} value={notas} onChange={e => setNotas(e.target.value)} placeholder="Opcional" />
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={alCerrar} className="rounded-lg border border-slate-300 px-4 py-2">Cancelar</button>
          <button type="submit" disabled={guardando} className="rounded-lg bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-700 disabled:opacity-60">{cita ? 'Guardar' : 'Agendar'}</button>
        </div>
      </form>
    </div>
  );
}
