import { useCallback, useEffect, useState } from 'react';
import { BellPlus, Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { clientesAPI, mascotasAPI, mensajeDeError, recordatoriosAPI } from '../../services/api';
import ListaMascotas from '../mascotas/ListaMascotas';
import { formatearDinero, formatearFecha } from '../../utils/formato';
import { TIPOS_RECORDATORIO, fechaLarga } from '../../utils/recordatorios';
import RecordatorioFormulario from '../recordatorios/RecordatorioFormulario';

const NOMBRES_MOVIMIENTO = { acumulo: 'Compra', canje: 'Pagó con puntos', cancelacion: 'Venta cancelada', ajuste: 'Ajuste' };

// Ficha del cliente para la caja: mascotas, recordatorios abiertos y lealtad.
export default function FichaCliente({ cliente, configLealtad, alCerrar }) {
  const [mascotas, setMascotas] = useState([]);
  const [recordatorios, setRecordatorios] = useState([]);
  const [lealtad, setLealtad] = useState(null);
  const [programando, setProgramando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [m, r, l] = await Promise.all([
        mascotasAPI.listar(cliente.id),
        recordatoriosAPI.listar({ vista: 'abiertos', cliente: cliente.id }),
        cliente.tipo === 'publico' ? clientesAPI.lealtad(cliente.id) : Promise.resolve(null)
      ]);
      setMascotas(m.data.datos);
      setRecordatorios(r.data.datos);
      setLealtad(l?.data.datos || null);
    } catch (e) {
      toast.error(mensajeDeError(e, 'No se pudo cargar la ficha'));
    }
  }, [cliente.id, cliente.tipo]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-20" role="dialog" aria-modal="true" onKeyDown={e => e.key === 'Escape' && !programando && alCerrar()}>
      <div className="bg-white rounded-xl shadow-lg w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{cliente.nombre}</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>

        <ListaMascotas clienteId={cliente.id} mascotas={mascotas} alCambiar={cargar} propietario={cliente.nombre} telefono={cliente.whatsapp || cliente.telefono} />

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Recordatorios</h3>
            <button type="button" onClick={() => setProgramando(true)} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"><BellPlus size={16} /> Nuevo recordatorio</button>
          </div>
          {recordatorios.length === 0 && <p className="text-sm text-slate-500">Sin recordatorios abiertos.</p>}
          <ul className="divide-y divide-slate-100 text-sm">
            {recordatorios.map(r => (
              <li key={r.id} className="py-1.5">
                <span className="font-medium">{TIPOS_RECORDATORIO[r.tipo]}</span>{r.mascota ? ` · ${r.mascota.nombre}` : ''}: {r.descripcion}
                <span className="block text-xs text-slate-500">{fechaLarga(r.fecha)} · aviso {r.diasAntes} días antes{r.repetirCadaDias ? ` · se repite cada ${r.repetirCadaDias} días` : ''}{r.estado === 'avisado' ? ' · ya avisado' : ''}</span>
              </li>
            ))}
          </ul>
        </section>

        {lealtad && configLealtad && (
          <section className="space-y-2">
            <h3 className="font-semibold flex items-center gap-2"><Star size={18} className="text-amber-500" aria-hidden="true" /> Lealtad</h3>
            <p className="text-sm">{lealtad.puntos} puntos ({formatearDinero(lealtad.puntos * configLealtad.valorPunto)}) · {lealtad.costales} costales premium en el ciclo actual</p>
            {lealtad.movimientos.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                <tbody>
                  {lealtad.movimientos.slice(0, 10).map(m => (
                    <tr key={m.id} className="border-t border-slate-100">
                      <td className="py-1">{formatearFecha(m.fecha)}</td>
                      <td className="py-1">{NOMBRES_MOVIMIENTO[m.tipo]}{m.folio ? ` ${m.folio}` : ''}</td>
                      <td className="py-1 text-right tabular-nums">{m.puntos > 0 ? `+${m.puntos}` : m.puntos} pts</td>
                      <td className="py-1 text-right tabular-nums">{m.costales ? `${m.costales > 0 ? '+' : ''}${m.costales} costales` : ''}</td>
                    </tr>
                  ))}
                </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
      {programando && <RecordatorioFormulario cliente={cliente} alCerrar={() => setProgramando(false)} alGuardar={cargar} />}
    </div>
  );
}
