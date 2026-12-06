import { useState } from 'react';
import { Package } from 'lucide-react';
import { urlFoto } from '../utils/fotos';

const TAMANOS = { xs: 'w-8 h-8', sm: 'w-10 h-10', lg: 'w-32 h-32' };

// Miniatura del producto; sin foto (o si no carga) muestra un icono
export default function FotoProducto({ producto, tamano = 'sm', className = '' }) {
  const [fallo, setFallo] = useState(null);
  const url = urlFoto(producto?.foto);
  const caja = `${TAMANOS[tamano]} shrink-0 rounded-lg border border-slate-200 bg-slate-50 ${className}`;
  if (!url || fallo === url) {
    return <span className={`${caja} grid place-items-center text-slate-300`} aria-hidden="true"><Package size={tamano === 'lg' ? 40 : 16} /></span>;
  }
  return <img src={url} alt="" loading="lazy" onError={() => setFallo(url)} className={`${caja} object-cover`} />;
}
