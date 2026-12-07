import { useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { mascotasAPI, mensajeDeError } from '../../services/api';
import { ESPECIES, TAMANOS } from '../../utils/recordatorios';

const campo = 'w-full rounded-lg border border-slate-300 px-3 py-2';

const inicial = m => ({
  nombre: m?.nombre || '', especie: m?.especie || 'perro', raza: m?.raza || '', sexo: m?.sexo || '', tamano: m?.tamano || '',
  color: m?.color || '', esterilizada: Boolean(m?.esterilizada), nacimiento: m?.nacimiento || '',
  peso: m?.peso ? String(m.peso / 1000) : '', notas: m?.notas || ''
});

// Alta o edición de una mascota (mascota = null → nueva para `clienteId`)
export default function MascotaFormulario({ clienteId, mascota = null, alCerrar, alGuardar }) {
  const [f, setF] = useState(() => inicial(mascota));
  const [guardando, setGuardando] = useState(false);
  const cambiar = (k, v) => setF(x => ({ ...x, [k]: v }));

  const guardar = async e => {
    e.preventDefault();
    const peso = f.peso.trim() ? Math.round(Number(f.peso.replace(',', '.')) * 1000) : null;
    if (Number.isNaN(peso)) return toast.error('Peso en kg, por ejemplo 12.5');
    const datos = {
      nombre: f.nombre.trim(), especie: f.especie, raza: f.raza.trim(), sexo: f.sexo, tamano: f.tamano, color: f.color.trim(),
      esterilizada: f.esterilizada, nacimiento: f.nacimiento, notas: f.notas.trim(), ...(peso !== null || mascota ? { peso } : {})
    };
    setGuardando(true);
    try {
      if (mascota) await mascotasAPI.actualizar(mascota.id, datos);
      else await mascotasAPI.crear({ cliente: clienteId, ...datos });
      toast.success(mascota ? 'Mascota actualizada' : `${datos.nombre} registrado`);
      alGuardar();
      alCerrar();
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudo guardar la mascota'));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true" onKeyDown={e => e.key === 'Escape' && alCerrar()}>
      <form onSubmit={guardar} className="bg-white rounded-xl shadow-lg w-full max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{mascota ? `Editar a ${mascota.nombre}` : 'Nueva mascota'}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>
        <fieldset disabled={guardando} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm sm:col-span-2">Nombre
            <input className={campo} value={f.nombre} onChange={e => cambiar('nombre', e.target.value)} required maxLength={60} autoFocus />
          </label>
          <label className="block text-sm">Especie
            <select className={campo} value={f.especie} onChange={e => cambiar('especie', e.target.value)}>
              {Object.entries(ESPECIES).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
          <label className="block text-sm">Raza
            <input className={campo} value={f.raza} onChange={e => cambiar('raza', e.target.value)} maxLength={60} placeholder="Mestizo, Chihuahua…" />
          </label>
          <label className="block text-sm">Tamaño
            <select className={campo} value={f.tamano} onChange={e => cambiar('tamano', e.target.value)}>
              <option value="">—</option>
              {Object.entries(TAMANOS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
            </select>
          </label>
          <label className="block text-sm">Sexo
            <select className={campo} value={f.sexo} onChange={e => cambiar('sexo', e.target.value)}>
              <option value="">—</option>
              <option value="macho">Macho</option>
              <option value="hembra">Hembra</option>
            </select>
          </label>
          <label className="block text-sm">Color
            <input className={campo} value={f.color} onChange={e => cambiar('color', e.target.value)} maxLength={40} />
          </label>
          <label className="block text-sm">Nacimiento
            <input type="date" className={campo} value={f.nacimiento} onChange={e => cambiar('nacimiento', e.target.value)} />
          </label>
          <label className="block text-sm">Peso (kg)
            <input className={campo} inputMode="decimal" value={f.peso} onChange={e => cambiar('peso', e.target.value)} placeholder="12.5" />
          </label>
          <label className="flex items-center gap-2 text-sm self-end pb-2">
            <input type="checkbox" checked={f.esterilizada} onChange={e => cambiar('esterilizada', e.target.checked)} /> Esterilizada
          </label>
          <label className="block text-sm sm:col-span-2">Notas
            <input className={campo} value={f.notas} onChange={e => cambiar('notas', e.target.value)} maxLength={300} placeholder="Alergias, carácter…" />
          </label>
        </fieldset>
        <button type="submit" disabled={guardando} className="w-full rounded-lg bg-emerald-600 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50">
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
    </div>
  );
}
