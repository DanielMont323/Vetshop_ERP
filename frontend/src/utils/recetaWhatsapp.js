import { formatearCantidad, formatearFecha } from './formato';

// Mensaje para el propietario: medicamentos con indicaciones y el enlace a la receta completa.
export function textoRecetaWhatsapp(receta, url) {
  const nombre = receta.propietario.nombre.split(' ')[0];
  const lineas = receta.partidas.map(p => `• ${p.nombre} — ${formatearCantidad(p.cantidadPrescrita, p.unidad)}${p.indicaciones ? `: ${p.indicaciones}` : ''}`);
  return [
    `Hola ${nombre}, te compartimos la receta de ${receta.paciente.nombre} (R-${receta.folio}, ${formatearFecha(receta.fechaReceta)}) de Huellitas Vetshop:`,
    '',
    ...lineas,
    '',
    `Consúltala o descárgala aquí (válido 7 días): ${url}`
  ].join('\n');
}

// Con teléfono (10 dígitos de México) abre el chat directo; sin él, WhatsApp pide elegir el contacto.
export function whatsappReceta(telefono, texto) {
  const digitos = String(telefono || '').replace(/[^0-9]/g, '');
  const numero = digitos.length >= 10 ? `52${digitos.slice(-10)}` : '';
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}
