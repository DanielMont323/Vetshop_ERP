// Receta compartida: enlace PÚBLICO (sin sesión) que vence a los 7 días, para mandarla al
// propietario por WhatsApp. El enlace lleva un token firmado con una llave derivada (no sirve
// como sesión) que solo dice qué receta es; nunca expone el teléfono ni las entregas.
const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Receta = require('../models/Receta');
const Sucursal = require('../models/Sucursal');
const { conAlcance } = require('../helpers/alcance');
const { noEncontrado, conflicto } = require('../helpers/errores');
const almacenamiento = require('./almacenamiento');
const auditoria = require('./auditoria');

const VIGENCIA_DIAS = 7;
const AUDIENCIA = 'receta-publica';
const NO_VALIDO = 'El enlace de la receta no es válido o ya venció. Pide a la tienda que te lo envíe de nuevo.';

function llave() {
  if (!process.env.JWT_SECRET) throw new Error('Falta la variable JWT_SECRET');
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(AUDIENCIA).digest();
}

async function crearEnlace(alcance, actor, id) {
  const r = await Receta.findOne(conAlcance({ _id: new mongoose.Types.ObjectId(String(id)) }, alcance)).lean();
  if (!r) throw noEncontrado('Receta no encontrada');
  if (r.estado === 'cancelada') throw conflicto('La receta está cancelada; no se puede compartir', 'RECETA_CANCELADA');
  const token = jwt.sign({ r: String(r._id) }, llave(), { algorithm: 'HS256', audience: AUDIENCIA, expiresIn: `${VIGENCIA_DIAS}d` });
  await auditoria.registrar({ usuario: actor._id, accion: 'receta.compartir', entidad: 'Receta', entidadId: r._id, sucursal: r.sucursal });
  return { token, vence: new Date(Date.now() + VIGENCIA_DIAS * 86400000) };
}

async function recetaDelToken(token) {
  let datos;
  try {
    datos = jwt.verify(String(token), llave(), { algorithms: ['HS256'], audience: AUDIENCIA });
  } catch {
    throw noEncontrado(NO_VALIDO);
  }
  if (!mongoose.isValidObjectId(datos.r)) throw noEncontrado(NO_VALIDO);
  const r = await Receta.findById(datos.r).setOptions({ sinAlcance: true }).lean();
  if (!r || r.estado === 'cancelada') throw noEncontrado(NO_VALIDO);
  return { r, vence: new Date(datos.exp * 1000) };
}

// Solo lo que el propietario necesita ver
async function ver(token) {
  const { r, vence } = await recetaDelToken(token);
  const sucursal = await Sucursal.findById(r.sucursal).select('nombre').lean();
  return {
    folio: r.folio,
    sucursal: sucursal?.nombre || '',
    fechaReceta: r.fechaReceta,
    medico: r.medico,
    propietario: r.propietario.nombre,
    paciente: r.paciente,
    partidas: r.partidas.map(p => ({ nombre: p.nombre, unidad: p.unidad, cantidadPrescrita: p.cantidadPrescrita, indicaciones: p.indicaciones || '' })),
    observaciones: r.observaciones || '',
    validada: r.estado !== 'pendiente',
    archivo: r.archivo?.clave ? { nombre: r.archivo.nombre, tipo: r.archivo.tipo } : null,
    vence
  };
}

async function archivo(token) {
  const { r } = await recetaDelToken(token);
  if (!r.archivo?.clave) throw noEncontrado('La receta no tiene archivo');
  return { buffer: await almacenamiento.leer(r.archivo.clave), tipo: r.archivo.tipo, nombre: r.archivo.nombre };
}

module.exports = { crearEnlace, ver, archivo, VIGENCIA_DIAS };
