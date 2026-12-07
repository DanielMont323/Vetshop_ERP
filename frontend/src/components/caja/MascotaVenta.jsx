import { useEffect, useState } from 'react';
import { PawPrint } from 'lucide-react';
import { mascotasAPI } from '../../services/api';

// Para qué mascota es la compra (opcional): así aparece en su expediente. Solo con clientes registrados.
export default function MascotaVenta({ cliente, valor, onChange }) {
  const [mascotas, setMascotas] = useState([]);
  const clienteId = cliente && !cliente.esPublicoGeneral ? cliente.id : null;

  useEffect(() => {
    onChange('');
    setMascotas([]);
    if (!clienteId) return;
    mascotasAPI.listar(clienteId).then(r => setMascotas(r.data.datos)).catch(() => setMascotas([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  if (mascotas.length === 0) return null;
  return (
    <label className="flex items-center gap-2 px-1 text-sm">
      <PawPrint size={16} className="text-slate-500" aria-hidden="true" />
      <span className="text-slate-600">Para</span>
      <select className="rounded border border-slate-300 px-2 py-1" value={valor} onChange={e => onChange(e.target.value)} aria-label="Mascota para la que es la compra">
        <option value="">Sin indicar</option>
        {mascotas.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </select>
    </label>
  );
}
