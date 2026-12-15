// Avisos dentro del sistema (campanita). Quien los genera dice a qué sucursal y roles van; los dueños siempre
// reciben copia. Quien hizo la acción no se avisa a sí mismo.
const mongoose = require('mongoose');
const Aviso = require('../models/Aviso');
const Usuario = require('../models/Usuario');
const { noEncontrado, solicitudInvalida } = require('../helpers/errores');
const { deHoraLocal, diaLocal } = require('../helpers/fechas');
const auditoria = require('./auditoria');

const LIMITE = 50;

// Usuarios activos de esa sucursal con alguno de esos roles, más los dueños
async function destinatarios({ sucursal, roles = [], excluir }, session) {
  const filtro = {
    activo: true,
    $or: [{ rol: 'dueno' }, ...(sucursal && roles.length ? [{ rol: { $in: roles }, sucursales: sucursal }] : [])],
    ...(excluir && { _id: { $ne: excluir } })
  };
  return (await Usuario.find(filtro).select('_id').session(session || null).lean()).map(u => u._id);
}

async function crear({ tipo, titulo, detalle = [], enlace, sucursal, entidad, roles, excluir }, session) {
  const para = await destinatarios({ sucursal, roles, excluir }, session);
  if (!para.length) return null;
  const [aviso] = await Aviso.create([{ tipo, titulo, detalle, enlace, sucursal, entidad, destinatarios: para }], { session });
  return aviso;
}

function publico(a, usuarioId) {
  return {
    id: a._id, tipo: a.tipo, titulo: a.titulo, detalle: a.detalle || [], enlace: a.enlace || null, creado: a.visibleDesde || a.createdAt,
    leido: (a.leidoPor || []).some(u => u.equals(usuarioId))
  };
}

// Los mensajes programados no aparecen antes de su fecha
const yaVisible = (ahora = new Date()) => ({ $or: [{ visibleDesde: { $exists: false } }, { visibleDesde: null }, { visibleDesde: { $lte: ahora } }] });

async function mios(actor) {
  const filtro = { destinatarios: actor._id, ...yaVisible() };
  const lista = await Aviso.find(filtro).sort({ visibleDesde: -1, createdAt: -1 }).limit(LIMITE).lean();
  const sinLeer = await Aviso.countDocuments({ ...filtro, leidoPor: { $ne: actor._id } });
  return { datos: lista.map(a => publico(a, actor._id)), sinLeer };
}

async function marcarLeido(actor, id) {
  if (!mongoose.isValidObjectId(id)) throw noEncontrado('Aviso no encontrado');
  const r = await Aviso.updateOne({ _id: id, destinatarios: actor._id }, { $addToSet: { leidoPor: actor._id } });
  if (!r.matchedCount) throw noEncontrado('Aviso no encontrado');
}

async function marcarTodos(actor) {
  await Aviso.updateMany({ destinatarios: actor._id, leidoPor: { $ne: actor._id } }, { $addToSet: { leidoPor: actor._id } });
}

// ---- Mensajes del dueño a sus trabajadores ----
// Para: personas concretas, o todos los de una sucursal (opcionalmente solo ciertos roles). Fecha opcional
// (AAAA-MM-DD, hora de Tepic): aparece ese día a las 8:00; sin fecha, de inmediato.
const MAX_DIAS_PROGRAMADO = 30;

async function destinatariosMensaje({ usuarios = [], sucursal, roles = [] }, autor) {
  const filtro = { activo: true, _id: { $ne: autor } };
  if (usuarios.length) filtro._id = { $in: usuarios.map(u => new mongoose.Types.ObjectId(String(u))), $ne: autor };
  else if (sucursal) {
    filtro.sucursales = new mongoose.Types.ObjectId(String(sucursal));
    filtro.rol = roles.length ? { $in: roles } : { $ne: 'dueno' };
  } else throw solicitudInvalida('Elige a quién va el aviso: personas o una sucursal');
  const lista = await Usuario.find(filtro).select('_id').lean();
  if (!lista.length) throw solicitudInvalida('No hay usuarios activos para ese aviso');
  return lista.map(u => u._id);
}

function fechaVisible(fecha, ahora = new Date()) {
  if (!fecha || fecha <= diaLocal(ahora)) return undefined;
  const [a, m, d] = fecha.split('-').map(Number);
  const cuando = deHoraLocal(a, m, d, 8);
  if (cuando.getTime() - ahora.getTime() > MAX_DIAS_PROGRAMADO * 86400000) throw solicitudInvalida(`La fecha puede ser hasta ${MAX_DIAS_PROGRAMADO} días después de hoy`);
  return cuando;
}

async function enviarMensaje(actor, { titulo, texto, usuarios, sucursal, roles, fecha }) {
  const para = await destinatariosMensaje({ usuarios, sucursal, roles }, actor._id);
  const visibleDesde = fechaVisible(fecha);
  const detalle = texto ? texto.split('\n').map(l => l.trim()).filter(Boolean) : [];
  const aviso = await Aviso.create({
    tipo: 'mensaje', titulo, detalle: [...detalle, `— ${actor.nombre}`], destinatarios: para, autor: actor._id,
    ...(sucursal && !usuarios?.length && { sucursal }), ...(visibleDesde && { visibleDesde })
  });
  await auditoria.registrar({ usuario: actor._id, accion: 'aviso.enviar', entidad: 'Aviso', entidadId: aviso._id, despues: { titulo, destinatarios: para.length, visibleDesde } });
  return enviadoPublico(await Aviso.findById(aviso._id).populate('destinatarios', 'nombre').lean());
}

function enviadoPublico(a) {
  const leidos = new Set((a.leidoPor || []).map(String));
  const para = (a.destinatarios || []).map(u => ({ id: u._id, nombre: u.nombre, leido: leidos.has(String(u._id)) }));
  return {
    id: a._id, titulo: a.titulo, detalle: (a.detalle || []).slice(0, -1), enviado: a.createdAt, visibleDesde: a.visibleDesde || null,
    programado: Boolean(a.visibleDesde && a.visibleDesde > new Date()), para, leidos: para.filter(p => p.leido).length
  };
}

async function enviados(actor) {
  const lista = await Aviso.find({ tipo: 'mensaje', autor: actor._id }).sort({ createdAt: -1 }).limit(LIMITE).populate('destinatarios', 'nombre').lean();
  return lista.map(enviadoPublico);
}

// Borra un mensaje propio (programado o ya enviado): desaparece de la campanita de todos
async function borrarMensaje(actor, id) {
  if (!mongoose.isValidObjectId(id)) throw noEncontrado('Aviso no encontrado');
  const aviso = await Aviso.findOneAndDelete({ _id: id, tipo: 'mensaje', autor: actor._id });
  if (!aviso) throw noEncontrado('Aviso no encontrado');
  await auditoria.registrar({ usuario: actor._id, accion: 'aviso.borrar', entidad: 'Aviso', entidadId: aviso._id, antes: { titulo: aviso.titulo } });
}

module.exports = { crear, mios, marcarLeido, marcarTodos, destinatarios, enviarMensaje, enviados, borrarMensaje };
