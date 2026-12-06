import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { autorizacionesAPI } from '../services/api';

// Solicitudes de autorización a distancia que esperan al dueño. Se consultan cada 15 s (cada 5 s con la
// pantalla «Autorizaciones» abierta); cuando llega una nueva suena un aviso y vibra el celular.
const CADA_MS = 15000;
const CADA_MS_RAPIDO = 5000;
const AutorizacionesContext = createContext({ pendientes: [], recargar: () => {}, setRapido: () => {} });

export function avisar() {
  try {
    navigator.vibrate?.([200, 100, 200]);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.25].forEach(t => {
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      osc.frequency.value = 880;
      vol.gain.setValueAtTime(0.2, ctx.currentTime + t);
      vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
      osc.connect(vol).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* el navegador no permite sonido sin interacción: basta la campanita */ }
}

export function AutorizacionesProvider({ children }) {
  const { usuario, puede } = useAuth();
  const responde = Boolean(usuario && puede('autorizar:cancelacion'));
  const [pendientes, setPendientes] = useState([]);
  const [rapido, setRapido] = useState(false);
  const vistas = useRef(null);

  const recargar = useCallback(async () => {
    if (!responde) return;
    try {
      const lista = (await autorizacionesAPI.pendientes()).data.datos;
      const antes = vistas.current;
      if (antes && lista.some(s => !antes.has(s.id))) avisar();
      vistas.current = new Set(lista.map(s => s.id));
      setPendientes(lista);
    } catch { /* se reintenta en la siguiente vuelta */ }
  }, [responde]);

  useEffect(() => {
    if (!responde) {
      setPendientes([]);
      vistas.current = null;
      return undefined;
    }
    recargar();
    const t = setInterval(recargar, rapido ? CADA_MS_RAPIDO : CADA_MS);
    const alVolver = () => document.visibilityState === 'visible' && recargar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [responde, rapido, recargar]);

  return <AutorizacionesContext.Provider value={{ pendientes, recargar, setRapido, responde }}>{children}</AutorizacionesContext.Provider>;
}

export const useAutorizaciones = () => useContext(AutorizacionesContext);
