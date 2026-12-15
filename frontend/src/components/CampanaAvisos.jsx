import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { avisosAPI } from '../services/api';
import { avisar } from '../contexts/AutorizacionesContext';
import { formatearFecha } from '../utils/formato';

// Campanita de avisos (mercancía en camino, recibida, cancelada…). Se consulta cada 30 s y al volver a la
// pestaña; cuando llega uno nuevo suena y vibra. Al abrir un aviso se marca leído y lleva a su pantalla.
const CADA_MS = 30000;
const ANCHO = 352; // 22rem
const MARGEN = 8;

// Posición del panel pegada a la campanita pero siempre dentro de la pantalla: en PC la campanita puede quedar
// a la izquierda (el menú ocupa dos renglones) y en el celular a la derecha.
function posicionPanel(boton) {
  const r = boton.getBoundingClientRect();
  const vw = window.innerWidth;
  const ancho = Math.min(ANCHO, vw - MARGEN * 2);
  const izquierda = Math.min(Math.max(r.right - ancho, MARGEN), vw - ancho - MARGEN);
  const arriba = r.bottom + MARGEN;
  return { left: izquierda, top: arriba, width: ancho, maxHeight: Math.max(200, Math.min(window.innerHeight * 0.7, window.innerHeight - arriba - MARGEN)) };
}

export default function CampanaAvisos() {
  const navigate = useNavigate();
  const [datos, setDatos] = useState([]);
  const [sinLeer, setSinLeer] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const vistos = useRef(null);
  const caja = useRef(null);
  const boton = useRef(null);
  const [pos, setPos] = useState(null);

  const recargar = useCallback(async () => {
    try {
      const r = (await avisosAPI.mios()).data;
      const antes = vistos.current;
      if (antes && r.datos.some(a => !a.leido && !antes.has(a.id))) avisar();
      vistos.current = new Set(r.datos.map(a => a.id));
      setDatos(r.datos);
      setSinLeer(r.sinLeer);
    } catch { /* se reintenta en la siguiente vuelta */ }
  }, []);

  useEffect(() => {
    recargar();
    const t = setInterval(recargar, CADA_MS);
    const alVolver = () => document.visibilityState === 'visible' && recargar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [recargar]);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = e => !caja.current?.contains(e.target) && setAbierto(false);
    const esc = e => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fuera);
      document.removeEventListener('keydown', esc);
    };
  }, [abierto]);

  useLayoutEffect(() => {
    if (!abierto) return undefined;
    const medir = () => boton.current && setPos(posicionPanel(boton.current));
    medir();
    window.addEventListener('resize', medir);
    window.addEventListener('scroll', medir, true);
    return () => {
      window.removeEventListener('resize', medir);
      window.removeEventListener('scroll', medir, true);
    };
  }, [abierto]);

  const abrir = async a => {
    setAbierto(false);
    if (!a.leido) {
      await avisosAPI.leido(a.id).catch(() => {});
      recargar();
    }
    if (a.enlace) navigate(a.enlace);
  };

  const todos = async () => {
    await avisosAPI.todosLeidos().catch(() => {});
    recargar();
  };

  return (
    <div className="relative" ref={caja}>
      <button
        ref={boton} type="button" onClick={() => setAbierto(v => !v)} aria-expanded={abierto} title="Avisos"
        aria-label={sinLeer ? `${sinLeer} avisos sin leer` : 'Avisos'}
        className={`relative p-2 rounded-lg hover:bg-slate-100 ${sinLeer ? 'text-sky-700' : 'text-slate-500'}`}
      >
        <Bell size={20} aria-hidden="true" />
        {sinLeer > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-600 text-white text-xs font-semibold grid place-items-center">{sinLeer > 99 ? '99+' : sinLeer}</span>
        )}
      </button>
      {abierto && pos && (
        <div style={pos} className="fixed overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg z-30">
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
            <span className="font-semibold text-sm">Avisos</span>
            {sinLeer > 0 && <button type="button" onClick={todos} className="text-xs text-emerald-700 hover:underline">Marcar todos como leídos</button>}
          </div>
          {datos.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-500">No tienes avisos.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {datos.map(a => (
                <li key={a.id}>
                  <button type="button" onClick={() => abrir(a)} className={`w-full text-left px-3 py-2 hover:bg-slate-50 ${a.leido ? '' : 'bg-sky-50'}`}>
                    <p className={`text-sm ${a.leido ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>{a.titulo}</p>
                    {a.detalle.slice(0, 4).map((d, i) => <p key={i} className="text-xs text-slate-600">{d}</p>)}
                    {a.detalle.length > 4 && <p className="text-xs text-slate-500">…</p>}
                    <p className="text-xs text-slate-400 mt-0.5">{formatearFecha(a.creado, true)}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
