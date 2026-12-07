import { useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { carnetAPI, mensajeDeError } from '../../services/api';
import { sumarDias } from '../../utils/recordatorios';
import BuscadorProducto from '../BuscadorProducto';

const campo = 'mt-1 w-full rounded border border-slate-300 px-2 py-1.5';
// Atajos de la próxima dosis (cachorros cada 21 días, refuerzo anual, desparasitar cada 3 meses…)
const ATAJOS = [['21 días', 21], ['1 mes', 30], ['3 meses', 91], ['6 meses', 182], ['1 año', 365]];

// Registrar una vacuna o desparasitación en el carnet de la mascota.
export default function AplicacionFormulario({ mascota, hoy, alCerrar, alGuardar }) {
  const [f, setF] = useState({ tipo: 'vacuna', fecha: hoy, nombre: '', lote: '', peso: '', proximaFecha: '', aplicadoPor: '', notas: '' });
  const [producto, setProducto] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (k, v) => setF(x => ({ ...x, [k]: v }));

  const enviar = async e => {
    e.preventDefault();
    const peso = f.peso === '' ? undefined : Math.round(Number(f.peso) * 1000);
    if (peso !== undefined && (!Number.isFinite(peso) || peso <= 0)) return toast.error('Peso en kg, por ejemplo 4.5');
    if (!producto && !f.nombre.trim()) return toast.error('Elige el producto o escribe el nombre');
    setGuardando(true);
    try {
      const { data } = await carnetAPI.registrar({
        mascota: mascota.id, tipo: f.tipo, fecha: f.fecha, producto: producto?.id, nombre: f.nombre.trim() || undefined,
        lote: f.lote.trim() || undefined, peso, proximaFecha: f.proximaFecha || undefined,
        aplicadoPor: f.aplicadoPor.trim() || undefined, notas: f.notas.trim() || undefined
      });
      toast.success(data.datos.recordatorio ? 'Registrado. Se programó el recordatorio de la próxima dosis' : 'Registrado en el carnet');
      alGuardar();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo registrar'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={enviar} className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-3 text-sm">
      <div className="flex items-center justify-between">
        <p className="font-medium">Registrar en el carnet de {mascota.nombre}</p>
        <button type="button" onClick={alCerrar} aria-label="Cerrar formulario" className="text-slate-500"><X size={18} /></button>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label>Tipo
          <select className={campo} value={f.tipo} onChange={e => cambiar('tipo', e.target.value)}>
            <option value="vacuna">Vacuna</option>
            <option value="desparasitacion">Desparasitación</option>
          </select>
        </label>
        <label>Fecha de aplicación
          <input type="date" className={campo} value={f.fecha} max={hoy} onChange={e => cambiar('fecha', e.target.value)} required />
        </label>
        <label>Peso (kg)
          <input className={campo} inputMode="decimal" placeholder="Opcional" value={f.peso} onChange={e => cambiar('peso', e.target.value)} />
        </label>
      </div>
      <div>
        <span>Producto</span>
        {producto ? (
          <p className="mt-1 flex items-center gap-2"><span className="font-medium">{producto.nombre}</span><button type="button" onClick={() => setProducto(null)} className="text-xs text-slate-500 underline">Cambiar</button></p>
        ) : (
          <div className="mt-1 space-y-2">
            <BuscadorProducto alElegir={setProducto} placeholder="Busca la vacuna o el desparasitante" />
            <input className={campo} placeholder="…o escribe el nombre (si se aplicó en otra clínica)" aria-label="Nombre de la vacuna o desparasitante" value={f.nombre} onChange={e => cambiar('nombre', e.target.value)} maxLength={120} />
          </div>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <label>Lote
          <input className={campo} value={f.lote} onChange={e => cambiar('lote', e.target.value)} maxLength={40} placeholder="Opcional" />
        </label>
        <label>Aplicó (MVZ o clínica)
          <input className={campo} value={f.aplicadoPor} onChange={e => cambiar('aplicadoPor', e.target.value)} maxLength={80} placeholder="Opcional" />
        </label>
      </div>
      <div>
        <label>Próxima dosis
          <input type="date" className={campo} value={f.proximaFecha} min={f.fecha} onChange={e => cambiar('proximaFecha', e.target.value)} />
        </label>
        <div className="mt-1 flex flex-wrap gap-2">
          {ATAJOS.map(([texto, dias]) => (
            <button key={dias} type="button" onClick={() => cambiar('proximaFecha', sumarDias(f.fecha, dias))} className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs hover:bg-slate-50">+{texto}</button>
          ))}
          {f.proximaFecha && <button type="button" onClick={() => cambiar('proximaFecha', '')} className="text-xs text-slate-500 underline">Sin próxima dosis</button>}
        </div>
        <p className="mt-1 text-xs text-slate-500">Con próxima dosis se programa el recordatorio de WhatsApp para avisarle al cliente.</p>
      </div>
      <label className="block">Notas
        <input className={campo} value={f.notas} onChange={e => cambiar('notas', e.target.value)} maxLength={300} placeholder="Opcional" />
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={guardando} className="rounded-lg bg-emerald-600 text-white px-4 py-2 hover:bg-emerald-700 disabled:opacity-60">Registrar</button>
      </div>
    </form>
  );
}
