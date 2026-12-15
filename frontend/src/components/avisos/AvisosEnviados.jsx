import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone, Trash2 } from 'lucide-react';
import { avisosAPI, mensajeDeError } from '../../services/api';
import { useDialogo } from '../../contexts/DialogoContext';
import { formatearFecha } from '../../utils/formato';
import EnviarAviso from './EnviarAviso';

// Avisos que el dueño mandó a sus trabajadores: a quién, quién ya lo leyó, y los programados.
export default function AvisosEnviados() {
  const { confirmar } = useDialogo();
  const [lista, setLista] = useState([]);
  const [nuevo, setNuevo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setLista((await avisosAPI.enviados()).data.datos);
    } catch (e) {
      toast.error(mensajeDeError(e, 'No se pudieron cargar los avisos enviados'));
    }
  }, []);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const borrar = async a => {
    if (!(await confirmar(`¿Borrar el aviso «${a.titulo}»? Desaparece de la campanita de todos.`, { textoAceptar: 'Sí, borrar', textoCancelar: 'No' }))) return;
    try {
      await avisosAPI.borrar(a.id);
      cargar();
    } catch (e) {
      toast.error(mensajeDeError(e, 'No se pudo borrar'));
    }
  };

  return (
    <div className="bg-white rounded-xl shadow p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold mr-auto flex items-center gap-2"><Megaphone size={18} aria-hidden="true" /> Avisos a trabajadores</h3>
        <button type="button" onClick={() => setNuevo(true)} className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm hover:bg-emerald-700">Avisar a trabajadores</button>
      </div>
      {lista.length === 0 ? (
        <p className="text-sm text-slate-500">Todavía no has mandado avisos. Les llegan en la campanita, con sonido.</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {lista.map(a => (
            <li key={a.id} className="py-2 flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.titulo}</p>
                {a.detalle.map((d, i) => <p key={i} className="text-slate-600">{d}</p>)}
                <p className="text-xs text-slate-500 mt-1">
                  {a.programado
                    ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">Programado para el {formatearFecha(a.visibleDesde, true)}</span>
                    : <>Enviado {formatearFecha(a.visibleDesde || a.enviado, true)} · Leído por {a.leidos} de {a.para.length}</>}
                </p>
                <p className="text-xs mt-0.5">
                  {a.para.map((p, i) => (
                    <span key={p.id} className={p.leido ? 'text-emerald-700' : 'text-slate-500'}>{i > 0 && ', '}{p.nombre}{p.leido && ' ✓'}</span>
                  ))}
                </p>
              </div>
              <button type="button" onClick={() => borrar(a)} aria-label={`Borrar aviso ${a.titulo}`} className="rounded-lg border border-slate-300 p-1.5 text-slate-500 hover:bg-slate-50"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {nuevo && <EnviarAviso alCerrar={() => setNuevo(false)} alEnviar={() => { setNuevo(false); cargar(); }} />}
    </div>
  );
}
