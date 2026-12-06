import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Camera, Trash2 } from 'lucide-react';
import { mensajeDeError, productosAPI } from '../services/api';
import { reducirFoto } from '../utils/fotos';
import FotoProducto from './FotoProducto';

// Foto del producto en su ficha: el dueño la toma con el celular o la elige de la computadora
export default function FotoProductoEditor({ producto, editable, alCambiar }) {
  const [actual, setActual] = useState(producto);
  const [subiendo, setSubiendo] = useState(false);
  const entrada = useRef(null);

  const aplicar = datos => {
    setActual(datos);
    alCambiar?.(datos);
  };

  const elegir = async e => {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    setSubiendo(true);
    try {
      const foto = await reducirFoto(archivo);
      aplicar((await productosAPI.subirFoto(producto.id, foto)).data.datos);
      toast.success('Foto guardada');
    } catch (error) {
      toast.error(error.response ? mensajeDeError(error, 'No se pudo subir la foto') : error.message);
    } finally {
      setSubiendo(false);
    }
  };

  const quitar = async () => {
    setSubiendo(true);
    try {
      aplicar((await productosAPI.quitarFoto(producto.id)).data.datos);
      toast.success('Foto quitada');
    } catch (error) {
      toast.error(mensajeDeError(error, 'No se pudo quitar la foto'));
    } finally {
      setSubiendo(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <FotoProducto producto={actual} tamano="lg" />
      {editable && (
        <div className="space-y-2">
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/*" className="hidden" onChange={elegir} aria-label="Elegir foto del producto" />
          <button type="button" disabled={subiendo} onClick={() => entrada.current?.click()} className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50">
            <Camera size={16} aria-hidden="true" /> {subiendo ? 'Subiendo…' : actual.foto ? 'Cambiar foto' : 'Agregar foto'}
          </button>
          {actual.foto && (
            <button type="button" disabled={subiendo} onClick={quitar} className="flex items-center gap-2 rounded-lg px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
              <Trash2 size={14} aria-hidden="true" /> Quitar foto
            </button>
          )}
          <p className="text-xs text-slate-500">JPG o PNG. Se reduce sola antes de subirla.</p>
        </div>
      )}
    </div>
  );
}
