import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ClipboardList, FileText, Plus, Scissors, ShoppingBag, Stethoscope, Syringe, X } from 'lucide-react';
import { expedienteAPI, mensajeDeError } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useDialogo } from '../../contexts/DialogoContext';
import { formatearDinero, formatearFecha } from '../../utils/formato';
import { describirMascota } from '../mascotas/ListaMascotas';
import { MOTIVOS_VISITA } from './motivos';
import VisitaFormulario from './VisitaFormulario';

const FILTROS = [['todo', 'Todo'], ['visita', 'Visitas'], ['carnet', 'Carnet'], ['estetica', 'Estética'], ['receta', 'Recetas'], ['compra', 'Compras']];
const ICONOS = { visita: Stethoscope, vacuna: Syringe, desparasitacion: Syringe, receta: FileText, compra: ShoppingBag, estetica: Scissors };
const ETIQUETA = { vacuna: 'Vacuna', desparasitacion: 'Desparasitación', receta: 'Receta', compra: 'Compra', estetica: 'Estética' };
const pasa = (filtro, tipo) => filtro === 'todo' || filtro === tipo || (filtro === 'carnet' && (tipo === 'vacuna' || tipo === 'desparasitacion'));

function Visita({ v, alAnular }) {
  return (
    <div className={v.anulada ? 'text-slate-400 line-through' : ''}>
      <p className="font-medium">{MOTIVOS_VISITA[v.motivo]}{v.peso ? ` · ${(v.peso / 1000).toLocaleString('es-MX')} kg` : ''} <span className="font-normal text-xs text-slate-500">· atendió {v.atendio}</span></p>
      {v.condicion && <p><span className="text-slate-500">Llegó: </span>{v.condicion}</p>}
      {v.observaciones && <p><span className="text-slate-500">Observaciones: </span>{v.observaciones}</p>}
      {v.indicaciones && <p><span className="text-slate-500">Indicaciones: </span>{v.indicaciones}</p>}
      {v.fechaProbableParto && <p className="text-emerald-700">Parto probable: {formatearFecha(`${v.fechaProbableParto}T12:00:00Z`)}</p>}
      {v.anulada ? <p className="text-xs">Anulada: {v.motivoAnulacion}</p> : <button type="button" onClick={() => alAnular(v)} className="text-xs text-slate-500 underline">Anular</button>}
    </div>
  );
}

// Expediente clínico: visitas, carnet, recetas y compras de la mascota en una sola línea de tiempo.
export default function ExpedienteMascota({ mascota, alCerrar, alCambiar }) {
  const { usuario } = useAuth();
  const { pedirTexto } = useDialogo();
  const [exp, setExp] = useState(null);
  const [filtro, setFiltro] = useState('todo');
  const [registrando, setRegistrando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setExp((await expedienteAPI.obtener(mascota.id)).data.datos);
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo cargar el expediente'));
    }
  }, [mascota.id]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardado = () => {
    setRegistrando(false);
    cargar();
    alCambiar?.();
  };

  const anular = async v => {
    const motivo = await pedirTexto('¿Por qué se anula esta visita?', { minimo: 3, textoAceptar: 'Anular', textoCancelar: 'Volver', peligro: true });
    if (!motivo) return;
    try {
      await expedienteAPI.anularVisita(v.id, motivo);
      guardado();
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo anular'));
    }
  };

  const lista = (exp?.linea || []).filter(i => pasa(filtro, i.tipo));
  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-3xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2"><ClipboardList size={20} aria-hidden="true" /> Expediente de {mascota.nombre}</h2>
            <p className="text-sm text-slate-600">{describirMascota(exp?.mascota || mascota)}</p>
            {exp?.propietario && <p className="text-xs text-slate-500">Propietario: {exp.propietario}</p>}
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>

        {!registrando && <button type="button" onClick={() => setRegistrando(true)} className="flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm hover:bg-emerald-700"><Plus size={16} /> Registrar visita</button>}
        {registrando && <VisitaFormulario mascota={mascota} atendioPorOmision={usuario?.nombre} alCerrar={() => setRegistrando(false)} alGuardar={guardado} />}

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar el expediente">
          {FILTROS.map(([v, t]) => (
            <button key={v} type="button" onClick={() => setFiltro(v)} aria-pressed={filtro === v} className={`rounded-full px-3 py-1 text-sm border ${filtro === v ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-300 hover:bg-slate-50'}`}>{t}</button>
          ))}
        </div>

        {!exp && <p className="text-sm text-slate-500">Cargando…</p>}
        {exp && lista.length === 0 && <p className="text-sm text-slate-500">Sin registros.</p>}
        <ol className="space-y-3">
          {lista.map(i => {
            const Icono = ICONOS[i.tipo];
            return (
              <li key={`${i.tipo}-${i.id}`} className="grid grid-cols-[6.5rem_1.5rem_1fr] gap-2 text-sm">
                <span className="text-slate-500">{formatearFecha(i.fecha)}</span>
                <Icono size={18} className="text-emerald-700 mt-0.5" aria-hidden="true" />
                {i.tipo === 'visita' ? <Visita v={i.visita} alAnular={anular} /> : (
                  <div>
                    <p className="font-medium">{i.titulo}{i.total !== undefined && ` · ${formatearDinero(i.total)}`} <span className="font-normal text-xs text-slate-500">· {ETIQUETA[i.tipo]}{i.tipo === 'compra' && !i.marcada ? ' del cliente' : ''}</span></p>
                    {i.detalle && <p className="text-slate-600">{i.detalle}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
