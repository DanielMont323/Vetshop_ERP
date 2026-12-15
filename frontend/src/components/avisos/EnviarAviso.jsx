import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { avisosAPI, mensajeDeError, usuariosAPI } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { hoyLocal } from '../../utils/formato';

const campo = 'mt-1 w-full rounded border border-slate-300 px-2 py-1.5';
const ROLES = [['cajero', 'Cajeros'], ['medico_responsable', 'Médicos'], ['almacen', 'Almacén']];

// El dueño manda un aviso a la campanita de sus trabajadores: a toda una sucursal (o solo ciertos puestos)
// o a personas concretas; hoy mismo o programado para otro día.
export default function EnviarAviso({ alCerrar, alEnviar }) {
  const { usuario } = useAuth();
  const [modo, setModo] = useState('sucursal');
  const [sucursal, setSucursal] = useState(usuario.sucursales[0]?.id || '');
  const [roles, setRoles] = useState([]);
  const [personas, setPersonas] = useState([]);
  const [elegidas, setElegidas] = useState([]);
  const [f, setF] = useState({ titulo: '', texto: '', fecha: '' });
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    usuariosAPI.listar()
      .then(r => setPersonas(r.data.datos.filter(u => u.id !== usuario.id && u.rol !== 'dueno')))
      .catch(() => toast.error('No se pudo cargar la lista de usuarios'));
  }, [usuario.id]);

  const alternar = (lista, setLista, v) => setLista(lista.includes(v) ? lista.filter(x => x !== v) : [...lista, v]);

  const enviar = async e => {
    e.preventDefault();
    if (!f.titulo.trim()) return toast.error('Escribe el aviso');
    if (modo === 'personas' && !elegidas.length) return toast.error('Elige al menos a una persona');
    setEnviando(true);
    try {
      const para = modo === 'personas' ? { usuarios: elegidas } : { sucursal, roles };
      const { data } = await avisosAPI.enviar({ titulo: f.titulo.trim(), texto: f.texto.trim() || undefined, fecha: f.fecha || undefined, ...para });
      toast.success(data.datos.programado ? `Aviso programado para ${data.datos.para.length} persona(s)` : `Aviso enviado a ${data.datos.para.length} persona(s)`);
      alEnviar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo enviar el aviso'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true" onKeyDown={e => e.key === 'Escape' && alCerrar()}>
      <form onSubmit={enviar} className="bg-white rounded-xl shadow-lg w-full max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Avisar a trabajadores</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>

        <fieldset className="space-y-2">
          <legend className="font-medium">Para</legend>
          <div className="flex rounded-lg border border-slate-300 overflow-hidden w-fit" role="group">
            {[['sucursal', 'Una sucursal'], ['personas', 'Personas']].map(([v, t]) => (
              <button key={v} type="button" onClick={() => setModo(v)} aria-pressed={modo === v} className={`px-3 py-1.5 ${modo === v ? 'bg-emerald-600 text-white' : 'hover:bg-slate-50'}`}>{t}</button>
            ))}
          </div>
          {modo === 'sucursal' ? (
            <>
              <select className={campo} value={sucursal} onChange={e => setSucursal(e.target.value)} aria-label="Sucursal">
                {usuario.sucursales.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
              <div className="flex flex-wrap gap-3">
                {ROLES.map(([v, t]) => (
                  <label key={v} className="flex items-center gap-1"><input type="checkbox" checked={roles.includes(v)} onChange={() => alternar(roles, setRoles, v)} /> {t}</label>
                ))}
              </div>
              <p className="text-xs text-slate-500">Sin marcar ningún puesto, le llega a todos los de esa sucursal.</p>
            </>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded border border-slate-200 divide-y divide-slate-100">
              {personas.map(p => (
                <label key={p.id} className="flex items-center gap-2 px-2 py-1.5">
                  <input type="checkbox" checked={elegidas.includes(p.id)} onChange={() => alternar(elegidas, setElegidas, p.id)} />
                  <span>{p.nombre}</span>
                </label>
              ))}
              {!personas.length && <p className="px-2 py-2 text-slate-500">No hay trabajadores registrados.</p>}
            </div>
          )}
        </fieldset>

        <label className="block"><span className="font-medium">Aviso</span>
          <input className={campo} value={f.titulo} maxLength={120} onChange={e => setF({ ...f, titulo: e.target.value })} placeholder="Ej. Revisar caducidades del refrigerador" /></label>
        <label className="block"><span className="font-medium">Detalle (opcional)</span>
          <textarea className={campo} rows={3} maxLength={1000} value={f.texto} onChange={e => setF({ ...f, texto: e.target.value })} /></label>
        <label className="block"><span className="font-medium">¿Cuándo?</span>
          <input type="date" className={campo} min={hoyLocal()} value={f.fecha} onChange={e => setF({ ...f, fecha: e.target.value })} />
          <span className="text-xs text-slate-500">Vacío o hoy: llega de inmediato. Otro día: aparece ese día a las 8:00 (hasta 30 días).</span></label>

        <div className="flex justify-end gap-3">
          <button type="button" onClick={alCerrar} className="rounded-lg border border-slate-300 px-4 py-2">Cancelar</button>
          <button type="submit" disabled={enviando} className="rounded-lg bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-700 disabled:opacity-60">Enviar aviso</button>
        </div>
      </form>
    </div>
  );
}
