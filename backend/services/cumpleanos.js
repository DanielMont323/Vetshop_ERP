// Cumpleaños de clientes (campo cumpleanos: 'MM-DD' o 'AAAA-MM-DD') y de mascotas (nacimiento 'AAAA-MM-DD').
// rango: hoy | semana (hoy y los 6 días siguientes) | mes (el mes en curso). Fechas en hora de Tepic.
const Cliente = require('../models/Cliente');
const Mascota = require('../models/Mascota');
const { diaLocal } = require('../helpers/fechas');

const pad = n => String(n).padStart(2, '0');
const RANGOS = ['hoy', 'semana', 'mes'];

// Días del rango como { 'MM-DD': 'AAAA-MM-DD' } (la fecha de este año en que cae el cumpleaños)
function diasDelRango(rango, hoyYmd) {
  const [a, m, d] = hoyYmd.split('-').map(Number);
  const inicio = rango === 'mes' ? new Date(Date.UTC(a, m - 1, 1)) : new Date(Date.UTC(a, m - 1, d));
  const total = rango === 'hoy' ? 1 : rango === 'semana' ? 7 : new Date(Date.UTC(a, m, 0)).getUTCDate();
  const dias = {};
  for (let i = 0; i < total; i++) {
    const f = new Date(inicio.getTime() + i * 86400000);
    const ymd = `${f.getUTCFullYear()}-${pad(f.getUTCMonth() + 1)}-${pad(f.getUTCDate())}`;
    dias[ymd.slice(5)] = ymd;
  }
  // 29 de febrero en año no bisiesto: se celebra el 28
  if (dias['02-28'] && !dias['02-29']) dias['02-29'] = dias['02-28'];
  return dias;
}

const anios = (nacio, fecha) => (/^\d{4}-/.test(nacio) ? Number(fecha.slice(0, 4)) - Number(nacio.slice(0, 4)) : null);
const regexMeses = meses => new RegExp(`(^|-)(${[...meses].join('|')})-[0-9]{2}$`);

async function listar({ rango = 'hoy' } = {}, ahora = new Date()) {
  const hoy = diaLocal(ahora);
  const dias = diasDelRango(rango, hoy);
  const meses = new Set(Object.keys(dias).map(k => k.slice(0, 2)));

  const [clientes, mascotas] = await Promise.all([
    Cliente.find({ activo: { $ne: false }, esPublicoGeneral: { $ne: true }, cumpleanos: regexMeses(meses) }, { nombre: 1, whatsapp: 1, telefono: 1, cumpleanos: 1 }).lean(),
    Mascota.find({ activa: true, nacimiento: regexMeses(meses) }, { nombre: 1, especie: 1, raza: 1, nacimiento: 1, cliente: 1 }).populate('cliente', 'nombre whatsapp telefono activo').lean()
  ]);

  const persona = c => ({ id: c._id, nombre: c.nombre, whatsapp: c.whatsapp || '', telefono: c.telefono || '' });
  const lista = [];
  for (const c of clientes) {
    const fecha = dias[c.cumpleanos.slice(-5)];
    if (fecha) lista.push({ tipo: 'cliente', id: c._id, nombre: c.nombre, fecha, cumple: anios(c.cumpleanos, fecha), cliente: persona(c) });
  }
  for (const m of mascotas) {
    const fecha = dias[m.nacimiento.slice(5)];
    if (fecha && m.cliente && m.cliente.activo !== false && fecha > m.nacimiento) {
      lista.push({ tipo: 'mascota', id: m._id, nombre: m.nombre, especie: m.especie, raza: m.raza || '', fecha, cumple: anios(m.nacimiento, fecha), cliente: persona(m.cliente) });
    }
  }
  return { hoy, rango, cumpleanos: lista.sort((x, y) => x.fecha.localeCompare(y.fecha) || x.nombre.localeCompare(y.nombre, 'es')) };
}

module.exports = { listar, RANGOS, diasDelRango };
