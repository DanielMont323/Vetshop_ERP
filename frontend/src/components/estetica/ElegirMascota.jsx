import { useEffect, useState } from 'react';
import { mascotasAPI } from '../../services/api';
import BuscadorCliente from '../caja/BuscadorCliente';

// Elegir cliente (buscador) y luego una de sus mascotas.
export default function ElegirMascota({ valor, onChange }) {
  const [cliente, setCliente] = useState(null);
  const [mascotas, setMascotas] = useState([]);

  useEffect(() => {
    setMascotas([]);
    if (!cliente) return;
    mascotasAPI.listar(cliente.id).then(r => {
      setMascotas(r.data.datos);
      onChange(r.data.datos.length === 1 ? { cliente, mascota: r.data.datos[0] } : null);
    }).catch(() => setMascotas([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cliente?.id]);

  return (
    <div className="space-y-2">
      <BuscadorCliente cliente={cliente} alElegir={setCliente} alQuitar={() => { setCliente(null); onChange(null); }} />
      {cliente && mascotas.length === 0 && <p className="text-sm text-amber-700">Este cliente no tiene mascotas registradas: agrégala en el Directorio de clientes.</p>}
      {mascotas.length > 1 && (
        <select className="w-full rounded border border-slate-300 px-2 py-1.5" aria-label="Mascota" value={valor?.mascota.id || ''} onChange={e => onChange({ cliente, mascota: mascotas.find(m => m.id === e.target.value) })}>
          <option value="">Elige la mascota…</option>
          {mascotas.map(m => <option key={m.id} value={m.id}>{m.nombre}{m.raza ? ` · ${m.raza}` : ''}</option>)}
        </select>
      )}
      {valor && mascotas.length === 1 && <p className="text-sm">Mascota: <strong>{valor.mascota.nombre}</strong></p>}
    </div>
  );
}
