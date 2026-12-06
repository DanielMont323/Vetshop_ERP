// Avisos dentro del sistema (campanita). Quien los genera dice a qué sucursal y roles van; los dueños siempre
// reciben copia. Quien hizo la acción no se avisa a sí mismo.
const mongoose = require('mongoose');
const Aviso = require('../models/Aviso');
const Usuario = require('../models/Usuario');
const { noEncontrado } = require('../helpers/errores');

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
    id: a._id, tipo: a.tipo, titulo: a.titulo, detalle: a.detalle || [], enlace: a.enlace || null, creado: a.createdAt,
    leido: (a.leidoPor || []).some(u => u.equals(usuarioId))
  };
}

async function mios(actor) {
  const lista = await Aviso.find({ destinatarios: actor._id }).sort({ createdAt: -1 }).limit(LIMITE).lean();
  const sinLeer = await Aviso.countDocuments({ destinatarios: actor._id, leidoPor: { $ne: actor._id } });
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

module.exports = { crear, mios, marcarLeido, marcarTodos, destinatarios };
