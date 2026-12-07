import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Cake, MessageCircle, PawPrint, Pencil, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { configuracionAPI, cumpleanosAPI, mensajeDeError } from '../services/api';
import { ESPECIES, enlaceWhatsapp, fechaLarga } from '../utils/recordatorios';

const RANGOS = [['hoy', 'Hoy'], ['semana', 'Próximos 7 días'], ['mes', 'Este mes']];

const primerNombre = n => n.replace(/\s*\(.*\)\s*/g, ' ').trim().split(/\s+/)[0];
const edadTexto = c => (c.cumple ? `${c.cumple} ${c.cumple === 1 ? 'año' : 'años'}` : 'un año más');

export function armarMensaje(plantilla, c) {
  return plantilla
    .replaceAll('{cliente}', primerNombre(c.cliente.nombre))
    .replaceAll('{mascota}', c.tipo === 'mascota' ? c.nombre : '')
    .replaceAll('{edad}', edadTexto(c));
}

function EditorMensajes({ mensajes, alGuardar }) {
  const [f, setF] = useState(mensajes);
  const [guardando, setGuardando] = useState(false);
  const guardar = async e => {
    e.preventDefault();
    setGuardando(true);
    try {
      const { data } = await configuracionAPI.actualizar({ mensajes: { cumpleCliente: f.cumpleCliente.trim(), cumpleMascota: f.cumpleMascota.trim() } });
      toast.success('Mensajes guardados');
      alGuardar(data.datos.mensajes);
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudieron guardar los mensajes'));
    } finally {
      setGuardando(false);
    }
  };
  const area = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
  return (
    <form onSubmit={guardar} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm text-slate-600">Usa <code>{'{cliente}'}</code> para el nombre del cliente, <code>{'{mascota}'}</code> para la mascota y <code>{'{edad}'}</code> para los años que cumple.</p>
      <label className="block text-sm font-medium">Mensaje para el cumpleaños del cliente
        <textarea className={area} rows={3} maxLength={500} required value={f.cumpleCliente} onChange={e => setF({ ...f, cumpleCliente: e.target.value })} />
      </label>
      <label className="block text-sm font-medium">Mensaje para el cumpleaños de la mascota
        <textarea className={area} rows={3} maxLength={500} required value={f.cumpleMascota} onChange={e => setF({ ...f, cumpleMascota: e.target.value })} />
      </label>
      <button type="submit" disabled={guardando} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
        {guardando ? 'Guardando…' : 'Guardar mensajes'}
      </button>
    </form>
  );
}

// Cumpleaños de clientes y mascotas: felicitar por WhatsApp con el mensaje que define el dueño
export default function Cumpleanos() {
  const { puede } = useAuth();
  const [rango, setRango] = useState('hoy');
  const [datos, setDatos] = useState(null);
  const [mensajes, setMensajes] = useState(null);
  const [editando, setEditando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [c, conf] = await Promise.all([cumpleanosAPI.listar(rango), configuracionAPI.obtener()]);
      setDatos(c.data.datos);
      setMensajes(conf.data.datos.mensajes);
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudieron cargar los cumpleaños'));
    }
  }, [rango]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const lista = datos?.cumpleanos || [];
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold"><Cake aria-hidden="true" /> Cumpleaños</h1>
        {puede('configuracion:gestionar') && mensajes && (
          <button type="button" onClick={() => setEditando(x => !x)} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50">
            <Pencil size={14} aria-hidden="true" /> {editando ? 'Cerrar mensajes' : 'Editar mensajes'}
          </button>
        )}
      </div>
      {editando && mensajes && <EditorMensajes mensajes={mensajes} alGuardar={m => { setMensajes(m); setEditando(false); }} />}

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {RANGOS.map(([k, texto]) => (
          <button key={k} type="button" role="tab" aria-selected={rango === k} onClick={() => setRango(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${rango === k ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            {texto}
          </button>
        ))}
      </div>

      {!datos ? <p className="text-slate-500">Cargando…</p> : lista.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-slate-500">No hay cumpleaños {rango === 'hoy' ? 'hoy' : rango === 'semana' ? 'en los próximos 7 días' : 'este mes'}.</p>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {lista.map(c => {
            const esHoy = c.fecha === datos.hoy;
            const texto = mensajes ? armarMensaje(c.tipo === 'mascota' ? mensajes.cumpleMascota : mensajes.cumpleCliente, c) : '';
            return (
              <li key={`${c.tipo}-${c.id}`} className="flex flex-wrap items-center gap-3 p-3">
                <span className={`grid h-9 w-9 place-items-center rounded-full ${c.tipo === 'mascota' ? 'bg-amber-100 text-amber-700' : 'bg-sky-100 text-sky-700'}`}>
                  {c.tipo === 'mascota' ? <PawPrint size={18} aria-label="Mascota" /> : <User size={18} aria-label="Cliente" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {c.nombre}
                    {esHoy && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-800">¡Hoy!</span>}
                  </p>
                  <p className="text-sm text-slate-600">
                    {fechaLarga(c.fecha)} · {c.cumple ? `cumple ${edadTexto(c)}` : 'cumpleaños'}
                    {c.tipo === 'mascota' ? ` · ${ESPECIES[c.especie] || ''}${c.raza ? ` ${c.raza}` : ''} de ${c.cliente.nombre}` : ''}
                  </p>
                </div>
                {c.cliente.whatsapp ? (
                  <a href={enlaceWhatsapp(c.cliente.whatsapp, texto)} target="_blank" rel="noreferrer"
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700">
                    <MessageCircle size={16} aria-hidden="true" /> Felicitar
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">{c.cliente.telefono ? `Sin WhatsApp · tel. ${c.cliente.telefono}` : 'Sin WhatsApp registrado'}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-slate-500">El cumpleaños del cliente se captura en su ficha (Clientes → Editar); el de la mascota es su fecha de nacimiento.</p>
    </div>
  );
}
