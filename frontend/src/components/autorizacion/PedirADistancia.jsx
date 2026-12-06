import { useEffect, useRef, useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { autorizacionesAPI, mensajeDeError } from '../../services/api';
import { formatearFecha } from '../../utils/formato';

const CADA_MS = 3000;

// «¿El dueño no está?»: manda la operación a su celular y espera. Cuando la aprueba llama a
// alAprobar({ solicitud }) para que la ventana repita la operación con esa autorización.
//   tipo: venta.cancelar, ajuste, turno.retiro… (ver services/solicitudesAutorizacion del backend)
//   datos(): los MISMOS datos que se van a enviar (si cambian, la aprobación ya no corresponde)
// No se muestra al dueño (él escribe su PIN en persona).
export default function PedirADistancia({ tipo, datos, alAprobar, deshabilitado = false }) {
  const { usuario } = useAuth();
  const [solicitud, setSolicitud] = useState(null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [usando, setUsando] = useState(false);
  const [fallo, setFallo] = useState(false); // aprobada, pero la operación no se pudo registrar
  const ref = useRef(null);
  const usada = useRef(null);
  const pendiente = useRef(null);
  const alAprobarRef = useRef(alAprobar);
  alAprobarRef.current = alAprobar;

  // Consulta el estado mientras esté pendiente
  useEffect(() => {
    if (solicitud?.estado !== 'pendiente') return undefined;
    pendiente.current = solicitud.id;
    const t = setInterval(async () => {
      try {
        const s = (await autorizacionesAPI.obtener(solicitud.id)).data.datos;
        if (s.estado !== 'pendiente') setSolicitud(s);
      } catch { /* se reintenta en la siguiente vuelta */ }
    }, CADA_MS);
    return () => clearInterval(t);
  }, [solicitud?.id, solicitud?.estado]);

  // Repite la operación con la aprobación y luego revisa si quedó usada. Si no (faltó un dato, no hay
  // efectivo, otra sesión…), lo dice aquí y deja reintentar mientras la aprobación siga vigente.
  const usar = async id => {
    setUsando(true);
    setFallo(false);
    try {
      await alAprobarRef.current({ solicitud: id });
    } catch { /* la ventana ya mostró su error */ }
    try {
      const s = (await autorizacionesAPI.obtener(id)).data.datos;
      setSolicitud(s);
      setFallo(s.estado === 'aprobada');
    } catch { /* sin conexión: se queda como está */ }
    setUsando(false);
  };

  // Aprobada: se usa en cuanto llega
  useEffect(() => {
    if (solicitud?.estado === 'aprobada' && usada.current !== solicitud.id) {
      usada.current = solicitud.id;
      pendiente.current = null;
      usar(solicitud.id);
    }
    if (solicitud && solicitud.estado !== 'pendiente') pendiente.current = null;
  }, [solicitud]);

  // Si se cierra la ventana con una solicitud pendiente, se retira
  useEffect(() => () => {
    if (pendiente.current) autorizacionesAPI.retirar(pendiente.current).catch(() => {});
  }, []);

  if (!usuario || usuario.rol === 'dueno') return null;

  const pedir = async () => {
    setError('');
    // Valida el formulario, menos el usuario y PIN en persona (marcados con data-autorizacion)
    const form = ref.current?.closest('form');
    for (const el of form?.elements || []) {
      if (el.dataset?.autorizacion !== undefined || !el.willValidate) continue;
      if (!el.checkValidity()) return el.reportValidity();
    }
    setEnviando(true);
    try {
      setSolicitud((await autorizacionesAPI.pedir(tipo, datos())).data.datos);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo mandar la solicitud'));
    } finally {
      setEnviando(false);
    }
  };

  const retirar = async () => {
    const id = solicitud?.id;
    setSolicitud(null);
    setFallo(false);
    pendiente.current = null;
    if (id) await autorizacionesAPI.retirar(id).catch(() => {});
  };

  const estado = solicitud?.estado;
  return (
    <div ref={ref} className="sm:col-span-2 rounded-lg border border-dashed border-amber-300 bg-white/60 p-2 text-sm space-y-2">
      {!solicitud && (
        <button type="button" onClick={pedir} disabled={deshabilitado || enviando} className="flex items-center gap-2 text-amber-900 underline disabled:opacity-50 disabled:no-underline">
          <Smartphone size={16} aria-hidden="true" /> {enviando ? 'Mandando…' : '¿El dueño no está? Pedir autorización a su celular'}
        </button>
      )}
      {solicitud && (
        <div className="space-y-1" role="status" aria-live="polite">
          {estado === 'pendiente' && (
            <p className="flex items-center justify-between gap-2 font-medium text-amber-900">
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" /> Esperando a que el dueño apruebe…</span>
              <button type="button" onClick={retirar} className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"><X size={14} aria-hidden="true" /> Retirar</button>
            </p>
          )}
          {estado === 'aprobada' && !fallo && <p className="font-medium text-emerald-800">Aprobada por {solicitud.resueltaPorNombre}. {usando ? 'Registrando…' : ''}</p>}
          {estado === 'aprobada' && fallo && (
            <div role="alert" className="space-y-1">
              <p className="font-medium text-red-700">{solicitud.resueltaPorNombre} la aprobó, pero no se pudo registrar (revisa el mensaje de error). Corrige y reintenta; la aprobación sigue vigente hasta las {formatearFecha(solicitud.vence, true).split(' ').pop()} si no cambias los datos.</p>
              <button type="button" onClick={() => usar(solicitud.id)} disabled={usando} className="rounded border border-emerald-600 px-2 py-1 text-xs font-medium text-emerald-800 disabled:opacity-50">{usando ? 'Registrando…' : 'Reintentar'}</button>
            </div>
          )}
          {estado === 'usada' && <p className="font-medium text-emerald-800">Autorizada por {solicitud.resueltaPorNombre}.</p>}
          {estado === 'rechazada' && <p className="font-medium text-red-700">El dueño la rechazó{solicitud.motivoRechazo ? `: ${solicitud.motivoRechazo}` : ''}.</p>}
          {estado === 'vencida' && <p className="font-medium text-red-700">La solicitud venció sin respuesta.</p>}
          {estado === 'retirada' && <p className="text-slate-600">Solicitud retirada.</p>}
          <p className="text-xs text-slate-600">{solicitud.titulo}: {solicitud.detalle.join(' · ')}</p>
          {estado === 'pendiente' && <p className="text-xs text-slate-500">No cambies los datos mientras esperas. Vence a las {formatearFecha(solicitud.vence, true).split(' ').pop()}.</p>}
          {['rechazada', 'vencida', 'retirada', 'aprobada', 'usada'].includes(estado) && (
            <button type="button" onClick={() => { setSolicitud(null); setFallo(false); }} className="text-xs text-amber-900 underline">Pedir de nuevo</button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </div>
  );
}
