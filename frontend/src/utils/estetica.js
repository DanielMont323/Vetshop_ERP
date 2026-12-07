// Estética: catálogos para los formularios y fechas en hora de Tepic.
export const SERVICIOS = ['Baño', 'Corte', 'Corte higiénico', 'Corte de uñas', 'Limpieza de oídos', 'Glándulas', 'Deslanado', 'Baño antipulgas'];
export const ESTADOS_PELO = { bueno: 'Bueno', regular: 'Regular', malo: 'Malo' };
export const COMPORTAMIENTOS = { tranquilo: 'Tranquilo', nervioso: 'Nervioso', agresivo: 'Agresivo' };
export const HALLAZGOS = {
  nudos: 'Nudos', pulgas: 'Pulgas', garrapatas: 'Garrapatas', heridas: 'Heridas', piel_irritada: 'Piel irritada',
  oidos_sucios: 'Oídos sucios', unas_largas: 'Uñas largas'
};
export const ESTADOS_CITA = {
  agendada: { texto: 'Agendada', clase: 'bg-sky-100 text-sky-800' },
  atendida: { texto: 'Atendida', clase: 'bg-emerald-100 text-emerald-800' },
  cancelada: { texto: 'Cancelada', clase: 'bg-slate-200 text-slate-600' },
  no_asistio: { texto: 'No vino', clase: 'bg-amber-100 text-amber-800' }
};

const ZONA = 'America/Mazatlan';
const partes = fecha => Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).formatToParts(fecha).map(p => [p.type, p.value]));

// Instante → 'AAAA-MM-DDTHH:mm' en hora de Tepic (para <input type="datetime-local"> y la API)
export function aFechaHoraLocal(fecha = new Date()) {
  const p = partes(new Date(fecha));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export const diaDe = fecha => aFechaHoraLocal(fecha).slice(0, 10);
export const horaDe = fecha => aFechaHoraLocal(fecha).slice(11);
