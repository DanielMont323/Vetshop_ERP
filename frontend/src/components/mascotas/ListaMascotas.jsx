import { useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardList, PawPrint, Pencil, Plus, Syringe } from 'lucide-react';
import { mascotasAPI, mensajeDeError } from '../../services/api';
import { formatearFecha } from '../../utils/formato';
import { ESPECIES, TAMANOS } from '../../utils/recordatorios';
import MascotaFormulario from './MascotaFormulario';
import CarnetMascota from '../carnet/CarnetMascota';
import ExpedienteMascota from '../expediente/ExpedienteMascota';

// Edad aproximada a partir de 'AAAA-MM-DD'
export function edad(nacimiento) {
  if (!nacimiento) return '';
  const [a, m, d] = nacimiento.split('-').map(Number);
  const hoy = new Date();
  let meses = (hoy.getFullYear() - a) * 12 + (hoy.getMonth() + 1 - m) - (hoy.getDate() < d ? 1 : 0);
  if (meses < 0) return '';
  if (meses < 12) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  const anios = Math.floor(meses / 12);
  return `${anios} ${anios === 1 ? 'año' : 'años'}`;
}

export function describirMascota(m) {
  return [
    ESPECIES[m.especie], m.raza, TAMANOS[m.tamano], m.sexo === 'macho' ? 'Macho' : m.sexo === 'hembra' ? 'Hembra' : '', m.color,
    m.esterilizada ? 'Esterilizada' : '', m.peso ? `${(m.peso / 1000).toLocaleString('es-MX')} kg` : '',
    m.nacimiento ? `nació ${formatearFecha(`${m.nacimiento}T12:00:00Z`)} (${edad(m.nacimiento)})` : ''
  ].filter(Boolean).join(' · ');
}

// Mascotas de un cliente: lista, agregar, editar y dar de baja
export default function ListaMascotas({ clienteId, mascotas, alCambiar, propietario = '', telefono = '' }) {
  const [editando, setEditando] = useState(null); // null | 'nueva' | mascota
  const [carnet, setCarnet] = useState(null);
  const [expediente, setExpediente] = useState(null);

  const baja = async m => {
    try {
      await mascotasAPI.actualizar(m.id, { activa: false });
      alCambiar();
    } catch (err) {
      toast.error(mensajeDeError(err, 'No se pudo dar de baja'));
    }
  };

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2"><PawPrint size={18} aria-hidden="true" /> Mascotas</h3>
        <button type="button" onClick={() => setEditando('nueva')} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"><Plus size={16} aria-hidden="true" /> Agregar mascota</button>
      </div>
      {mascotas.length === 0 && <p className="text-sm text-slate-500">Sin mascotas registradas.</p>}
      <ul className="divide-y divide-slate-100 text-sm">
        {mascotas.map(m => (
          <li key={m.id} className="flex items-start gap-3 py-2">
            <div className="min-w-0">
              <p className="font-medium">{m.nombre}</p>
              <p className="text-slate-600">{describirMascota(m)}</p>
              {m.notas && <p className="text-xs text-slate-500">{m.notas}</p>}
            </div>
            <div className="ml-auto flex shrink-0 gap-3">
              <button type="button" onClick={() => setExpediente(m)} className="flex items-center gap-1 text-xs text-emerald-700 underline"><ClipboardList size={12} aria-hidden="true" /> Expediente</button>
              <button type="button" onClick={() => setCarnet(m)} className="flex items-center gap-1 text-xs text-emerald-700 underline"><Syringe size={12} aria-hidden="true" /> Carnet</button>
              <button type="button" onClick={() => setEditando(m)} className="flex items-center gap-1 text-xs text-emerald-700 underline"><Pencil size={12} aria-hidden="true" /> Editar</button>
              <button type="button" onClick={() => baja(m)} className="text-xs text-slate-500 underline">Dar de baja</button>
            </div>
          </li>
        ))}
      </ul>
      {expediente && <ExpedienteMascota mascota={expediente} alCerrar={() => setExpediente(null)} alCambiar={alCambiar} />}
      {carnet && <CarnetMascota mascota={carnet} propietario={propietario} telefono={telefono} alCerrar={() => setCarnet(null)} alCambiar={alCambiar} />}
      {editando && (
        <MascotaFormulario clienteId={clienteId} mascota={editando === 'nueva' ? null : editando} alCerrar={() => setEditando(null)} alGuardar={alCambiar} />
      )}
    </section>
  );
}
