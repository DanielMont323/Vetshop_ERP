import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarPlus, ChevronLeft, ChevronRight, MessageCircle, Scissors } from 'lucide-react';
import { esteticaAPI, mensajeDeError } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useDialogo } from '../contexts/DialogoContext';
import { ESTADOS_CITA, diaDe, horaDe } from '../utils/estetica';
import { fechaLarga, sumarDias } from '../utils/recordatorios';
import { enlaceChat } from '../utils/recetaWhatsapp';
import CitaFormulario from '../components/estetica/CitaFormulario';
import ServicioFormulario from '../components/estetica/ServicioFormulario';

const VISTAS = [['dia', 'Día'], ['semana', 'Semana']];

function mensajeCita(c) {
  return `Hola ${c.cliente.nombre.split(' ')[0]}, te recordamos la cita de estética de ${c.mascota.nombre} el ${fechaLarga(diaDe(c.fechaHora))} a las ${horaDe(c.fechaHora)} en Huellitas Vetshop${c.servicios.length ? ` (${c.servicios.join(', ')})` : ''}. ¡Te esperamos!`;
}

// Agenda de estética de la sucursal: citas del día o de la semana, atender, reprogramar, cancelar y avisar por WhatsApp.
export default function Estetica() {
  const { sucursalActiva } = useAuth();
  const { confirmar } = useDialogo();
  const [dia, setDia] = useState(diaDe(new Date()));
  const [vista, setVista] = useState('dia');
  const [citas, setCitas] = useState([]);
  const [modal, setModal] = useState(null); // { tipo: 'cita' | 'servicio', cita? }

  const hasta = vista === 'dia' ? dia : sumarDias(dia, 6);
  const cargar = useCallback(async () => {
    try {
      setCitas((await esteticaAPI.agenda({ desde: dia, hasta })).data.datos);
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo cargar la agenda'));
    }
  }, [dia, hasta]);
  useEffect(() => {
    cargar();
  }, [cargar, sucursalActiva]);

  const cerrarCita = async (c, estado) => {
    const texto = estado === 'cancelada' ? `¿Cancelar la cita de ${c.mascota.nombre}?` : `¿Marcar que ${c.mascota.nombre} no vino?`;
    if (!(await confirmar(texto, { textoAceptar: 'Sí', textoCancelar: 'Volver', peligro: estado === 'cancelada' }))) return;
    try {
      await esteticaAPI.actualizarCita(c.id, { estado });
      cargar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo actualizar la cita'));
    }
  };

  const guardado = () => {
    setModal(null);
    cargar();
  };

  const dias = [...new Set(citas.map(c => diaDe(c.fechaHora)))];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold flex items-center gap-2 mr-auto"><Scissors aria-hidden="true" /> Estética</h1>
        <button type="button" onClick={() => setModal({ tipo: 'servicio' })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">Registrar sin cita</button>
        <button type="button" onClick={() => setModal({ tipo: 'cita' })} className="flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-2 text-sm hover:bg-emerald-700"><CalendarPlus size={16} /> Nueva cita</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Anterior" onClick={() => setDia(d => sumarDias(d, vista === 'dia' ? -1 : -7))} className="rounded border border-slate-300 p-1.5"><ChevronLeft size={16} /></button>
        <input type="date" className="rounded border border-slate-300 px-2 py-1" aria-label="Día" value={dia} onChange={e => e.target.value && setDia(e.target.value)} />
        <button type="button" aria-label="Siguiente" onClick={() => setDia(d => sumarDias(d, vista === 'dia' ? 1 : 7))} className="rounded border border-slate-300 p-1.5"><ChevronRight size={16} /></button>
        <button type="button" onClick={() => setDia(diaDe(new Date()))} className="rounded border border-slate-300 px-3 py-1 text-sm">Hoy</button>
        <div className="ml-2 flex gap-1" role="group" aria-label="Vista">
          {VISTAS.map(([v, t]) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`rounded-full border px-3 py-1 text-sm ${vista === v ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'}`}>{t}</button>)}
        </div>
      </div>

      {citas.length === 0 && <p className="text-slate-500">Sin citas {vista === 'dia' ? `el ${fechaLarga(dia)}` : 'esta semana'}.</p>}
      {dias.map(d => (
        <div key={d} className="space-y-2">
          <h2 className="font-semibold">{fechaLarga(d).replace(/^./, l => l.toUpperCase())}</h2>
          <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
            {citas.filter(c => diaDe(c.fechaHora) === d).map(c => {
              const estado = ESTADOS_CITA[c.estado];
              const telefono = c.cliente.whatsapp || c.cliente.telefono;
              return (
                <li key={c.id} className="flex flex-wrap items-start gap-3 p-3 text-sm">
                  <span className="w-14 font-semibold">{horaDe(c.fechaHora)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{c.mascota.nombre}{c.mascota.raza && <span className="font-normal text-slate-500"> · {c.mascota.raza}</span>} <span className={`ml-1 rounded px-2 py-0.5 text-xs ${estado.clase}`}>{estado.texto}</span></p>
                    <p className="text-slate-600">{c.cliente.nombre}{c.servicios.length > 0 && ` · ${c.servicios.join(', ')}`}</p>
                    {c.notas && <p className="text-xs text-slate-500">{c.notas}</p>}
                  </div>
                  {c.estado === 'agendada' && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setModal({ tipo: 'servicio', cita: c })} className="rounded-lg bg-emerald-600 text-white px-3 py-1">Atender</button>
                      <a href={enlaceChat(telefono, mensajeCita(c))} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 px-3 py-1"><MessageCircle size={14} /> Avisar</a>
                      <button type="button" onClick={() => setModal({ tipo: 'cita', cita: c })} className="rounded-lg border border-slate-300 px-3 py-1">Reprogramar</button>
                      <button type="button" onClick={() => cerrarCita(c, 'no_asistio')} className="text-xs text-slate-500 underline">No vino</button>
                      <button type="button" onClick={() => cerrarCita(c, 'cancelada')} className="text-xs text-red-700 underline">Cancelar</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {modal?.tipo === 'cita' && <CitaFormulario cita={modal.cita} fechaInicial={dia} alCerrar={() => setModal(null)} alGuardar={guardado} />}
      {modal?.tipo === 'servicio' && <ServicioFormulario cita={modal.cita} alCerrar={() => setModal(null)} alGuardar={guardado} />}
    </section>
  );
}
