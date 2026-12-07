import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { MessageCircle, Plus, Syringe, X } from 'lucide-react';
import { carnetAPI, mensajeDeError } from '../../services/api';
import { useDialogo } from '../../contexts/DialogoContext';
import { formatearFecha } from '../../utils/formato';
import { enlaceChat } from '../../utils/recetaWhatsapp';
import { describirMascota } from '../mascotas/ListaMascotas';
import AplicacionFormulario from './AplicacionFormulario';

const dia = ymd => (ymd ? formatearFecha(`${ymd}T12:00:00Z`) : '—');
const NOMBRE_TIPO = { vacuna: 'Vacuna', desparasitacion: 'Desparasitación' };
const hoyLocal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mazatlan' }).format(new Date());

// Carnet digital de la mascota: vacunas y desparasitaciones, registrar, anular y mandarlo por WhatsApp.
export default function CarnetMascota({ mascota, propietario, telefono, alCerrar, alCambiar }) {
  const { pedirTexto } = useDialogo();
  const [carnet, setCarnet] = useState(null);
  const [registrando, setRegistrando] = useState(false);
  const hoy = hoyLocal();

  const cargar = useCallback(async () => {
    try {
      setCarnet((await carnetAPI.obtener(mascota.id)).data.datos);
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo cargar el carnet'));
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

  const anular = async a => {
    const motivo = await pedirTexto(`¿Por qué se anula «${a.nombre}» del ${dia(a.fecha)}?`, { minimo: 3, textoAceptar: 'Anular', textoCancelar: 'Volver', peligro: true });
    if (!motivo) return;
    try {
      await carnetAPI.anular(a.id, motivo);
      guardado();
      toast.success('Anulada');
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo anular'));
    }
  };

  // La ventana se abre antes de pedir el enlace para que el navegador no la bloquee
  const enviar = async () => {
    const ventana = window.open('', '_blank');
    try {
      const { token } = (await carnetAPI.enlace(mascota.id)).data.datos;
      const vigentes = (carnet?.aplicaciones || []).filter(a => !a.anulada);
      const proxima = vigentes.filter(a => a.proximaFecha && a.proximaFecha >= hoy).sort((x, y) => x.proximaFecha.localeCompare(y.proximaFecha))[0];
      const texto = [
        `Hola ${(propietario || '').split(' ')[0]}, te compartimos el carnet de ${mascota.nombre} de Huellitas Vetshop (${vigentes.length} registro${vigentes.length === 1 ? '' : 's'}).`,
        proxima ? `Próxima: ${proxima.nombre} el ${dia(proxima.proximaFecha)}.` : '',
        `Consúltalo aquí: ${window.location.origin}/carnet/${token}`
      ].filter(Boolean).join('\n');
      const destino = enlaceChat(telefono, texto);
      if (ventana) ventana.location.href = destino;
      else window.location.href = destino;
    } catch (error) {
      ventana?.close();
      toast.error(mensajeDeError(error, 'No se pudo preparar el enlace'));
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-30" role="dialog" aria-modal="true">
      <div className="bg-white rounded-xl shadow-lg w-full max-w-3xl max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2"><Syringe size={20} aria-hidden="true" /> Carnet de {mascota.nombre}</h2>
            <p className="text-sm text-slate-600">{describirMascota(carnet?.mascota || mascota)}</p>
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500"><X /></button>
        </div>

        <div className="flex flex-wrap gap-2">
          {!registrando && <button type="button" onClick={() => setRegistrando(true)} className="flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-sm hover:bg-emerald-700"><Plus size={16} /> Registrar vacuna o desparasitación</button>}
          <button type="button" onClick={enviar} className="flex items-center gap-1 rounded-lg border border-emerald-600 text-emerald-700 px-3 py-1.5 text-sm hover:bg-emerald-50" title={telefono ? `Enviar a ${telefono}` : 'Sin teléfono: elegirás el contacto en WhatsApp'}><MessageCircle size={16} /> Enviar carnet por WhatsApp</button>
        </div>

        {registrando && <AplicacionFormulario mascota={mascota} hoy={hoy} alCerrar={() => setRegistrando(false)} alGuardar={guardado} />}

        {!carnet && <p className="text-sm text-slate-500">Cargando…</p>}
        {carnet?.aplicaciones.length === 0 && <p className="text-sm text-slate-500">Todavía no tiene vacunas ni desparasitaciones registradas.</p>}
        {carnet?.aplicaciones.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left">
                <tr><th className="px-2 py-2">Fecha</th><th className="px-2 py-2">Aplicación</th><th className="px-2 py-2">Lote</th><th className="px-2 py-2 text-right">Peso</th><th className="px-2 py-2">Próxima</th><th className="px-2 py-2" /></tr>
              </thead>
              <tbody>
                {carnet.aplicaciones.map(a => (
                  <tr key={a.id} className={`border-t border-slate-100 align-top ${a.anulada ? 'text-slate-400 line-through' : ''}`}>
                    <td className="px-2 py-2 whitespace-nowrap">{dia(a.fecha)}</td>
                    <td className="px-2 py-2">
                      <span className="block">{a.nombre}</span>
                      <span className="text-xs text-slate-500">{NOMBRE_TIPO[a.tipo]}{a.aplicadoPor && ` · ${a.aplicadoPor}`}{a.notas && ` · ${a.notas}`}{a.anulada && ` · anulada: ${a.motivoAnulacion}`}</span>
                    </td>
                    <td className="px-2 py-2">{a.lote || '—'}</td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">{a.peso ? `${(a.peso / 1000).toLocaleString('es-MX')} kg` : '—'}</td>
                    <td className={`px-2 py-2 whitespace-nowrap ${!a.anulada && a.proximaFecha && a.proximaFecha < hoy ? 'text-red-700' : ''}`}>{dia(a.proximaFecha)}</td>
                    <td className="px-2 py-2 text-right">{!a.anulada && <button type="button" onClick={() => anular(a)} className="text-xs text-slate-500 underline">Anular</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
