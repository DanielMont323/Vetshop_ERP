import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { clientesAPI } from '../../services/api';

// Cliente de la venta: se escribe parte del nombre, teléfono o número de tarjeta y se elige de la lista.
// Sustituye al selector con todos los clientes (con cientos de clientes no cabían). `cliente` es el elegido.
export default function BuscadorCliente({ cliente, alElegir, alQuitar }) {
  const [q, setQ] = useState('');
  const [opciones, setOpciones] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const caja = useRef(null);

  useEffect(() => {
    const texto = q.trim();
    if (texto.length < 2) return setOpciones([]);
    let vigente = true;
    const t = setTimeout(() => {
      clientesAPI.listar({ q: texto, activo: true, limite: 12 })
        .then(r => vigente && (setOpciones(r.data.datos.filter(c => !c.esPublicoGeneral)), setActivo(0)))
        .catch(() => vigente && setOpciones([]));
    }, 200);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q]);

  useEffect(() => {
    const fuera = e => !caja.current?.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, []);

  const elegir = c => {
    alElegir(c);
    setQ('');
    setOpciones([]);
    setAbierto(false);
  };
  const teclas = e => {
    if (!opciones.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActivo(i => Math.min(i + 1, opciones.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActivo(i => Math.max(i - 1, 0)); }
    if (e.key === 'Enter') { e.preventDefault(); elegir(opciones[activo]); }
    if (e.key === 'Escape') setAbierto(false);
  };

  if (cliente && !cliente.esPublicoGeneral) {
    return (
      <span className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm">
        <span className="font-medium">{cliente.nombre}</span>
        {cliente.listaPrecios !== 'publico' && <span className="text-xs text-emerald-700">({cliente.listaPrecios})</span>}
        <button type="button" onClick={alQuitar} aria-label="Quitar cliente (volver a Público en general)" title="Volver a Público en general" className="text-slate-500 hover:text-slate-800"><X size={16} /></button>
      </span>
    );
  }
  return (
    <div ref={caja} className="relative">
      <label className="flex items-center gap-2 rounded-lg border border-slate-300 px-2 py-2 text-sm">
        <Search size={16} className="text-slate-400" aria-hidden="true" />
        <span className="sr-only">Buscar cliente</span>
        <input
          className="w-52 outline-none"
          placeholder="Público en general · buscar cliente"
          value={q}
          onChange={e => { setQ(e.target.value); setAbierto(true); }}
          onFocus={() => setAbierto(true)}
          onKeyDown={teclas}
        />
      </label>
      {abierto && q.trim().length >= 2 && (
        <ul className="absolute z-20 mt-1 w-80 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg text-sm" role="listbox">
          {opciones.length === 0 && <li className="px-3 py-2 text-slate-500">Sin resultados</li>}
          {opciones.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === activo}>
              <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => elegir(c)} className={`w-full text-left px-3 py-2 ${i === activo ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}>
                {c.nombre}
                <span className="block text-xs text-slate-500">
                  {[c.telefono || c.whatsapp, c.lealtad?.costales ? `${c.lealtad.costales} costales` : null, c.listaPrecios !== 'publico' ? c.listaPrecios : null].filter(Boolean).join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
