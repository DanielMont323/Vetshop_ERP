import { API_BASE_URL } from '../services/api';

// URL completa de la foto (el servidor la da relativa a /api, con ?v= que cambia al reemplazarla)
export const urlFoto = foto => (foto ? `${API_BASE_URL}${foto}` : null);

const LADO_MAXIMO = 800;

// Reduce la foto en el navegador antes de subirla (una foto del celular pesa 3-8 MB; así queda en ~100 KB)
export async function reducirFoto(archivo) {
  if (!archivo.type.startsWith('image/')) throw new Error('Elige una imagen (JPG o PNG)');
  let imagen;
  try {
    imagen = await createImageBitmap(archivo);
  } catch {
    throw new Error('No se pudo leer la imagen; prueba con una foto JPG o PNG');
  }
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff'; // PNG con transparencia → fondo blanco en JPG
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close?.();
  return new Promise((resolve, reject) => lienzo.toBlob(b => (b ? resolve(b) : reject(new Error('No se pudo preparar la foto'))), 'image/jpeg', 0.82));
}
