import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAutorizaciones } from '../../contexts/AutorizacionesContext';

// Encabezado del dueño: cuántas autorizaciones esperan su respuesta
export default function CampanaAutorizaciones() {
  const { pendientes, responde } = useAutorizaciones();
  if (!responde) return null;
  const n = pendientes.length;
  return (
    <Link
      to="/autorizaciones"
      aria-label={n ? `${n} autorizaciones pendientes` : 'Autorizaciones'}
      title="Autorizaciones"
      className={`relative p-2 rounded-lg hover:bg-slate-100 ${n ? 'text-amber-700' : 'text-slate-500'}`}
    >
      <ShieldCheck size={20} aria-hidden="true" />
      {n > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-600 text-white text-xs font-semibold grid place-items-center animate-pulse">{n}</span>
      )}
    </Link>
  );
}
