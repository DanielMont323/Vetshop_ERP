// Carnet digital de la mascota: vacunas y desparasitaciones (fecha, producto, lote, peso, próxima dosis).
// - La próxima dosis programa un recordatorio de WhatsApp en la sucursal que la registra.
// - Al aplicar otra dosis de lo mismo (mismo nombre), el recordatorio anterior que seguía abierto queda «hecho».
// - El peso registrado actualiza el de la mascota.
// - Enlace público de 30 días para mandar el carnet al propietario.
const mongoose = require('mongoose');
const Aplicacion = require('../models/Aplicacion');
const Mascota = require('../models/Mascota');
const Cliente = require('../models/Cliente');
const Producto = require('../models/Producto');
const Recordatorio = require('../models/Recordatorio');
const { sucursalDeEscritura } = require('../helpers/alcance');
const { solicitudInvalida, noEncontrado, conflicto } = require('../helpers/errores');
const { diaLocal } = require('../helpers/fechas');
const { firmar, verificar } = require('../helpers/enlacePublico');
const recordatorios = require('./recordatorios');
const { publica: mascotaPublica } = require('./mascotas');
const auditoria = require('./auditoria');

const aId = id => new mongoose.Types.ObjectId(String(id));
const VIGENCIA_DIAS = 30;
const AUDIENCIA = 'carnet-publico';
const NO_VALIDO = 'El enlace del carnet no es válido o ya venció. Pide a la tienda que te lo envíe de nuevo.';
const ABIERTOS = ['pendiente', 'avisado'];
const NOMBRE_TIPO = { vacuna: 'Vacuna', desparasitacion: 'Desparasitación' };

const publica = a => ({
  id: a._id, mascota: a.mascota, tipo: a.tipo, fecha: a.fecha, producto: a.producto || null, nombre: a.nombre,
  lote: a.lote || '', peso: a.peso ?? null, proximaFecha: a.proximaFecha || null, aplicadoPor: a.aplicadoPor || '',
  notas: a.notas || '', recordatorio: a.recordatorio || null, anulada: Boolean(a.anulada), motivoAnulacion: a.motivoAnulacion || '',
  creada: a.createdAt
});

function fechaValida(ymd, campo) {
  const [a, m, d] = String(ymd).split('-').map(Number);
  if (new Date(Date.UTC(a, m - 1, d)).toISOString().slice(0, 10) !== ymd) throw solicitudInvalida(`${campo}: fecha inválida`);
}

async function cargarMascota(id) {
  const m = await Mascota.findById(aId(id)).lean();
  if (!m) throw noEncontrado('Mascota no encontrada');
  return m;
}

async function obtener(mascotaId) {
  const mascota = await cargarMascota(mascotaId);
  const lista = await Aplicacion.find({ mascota: mascota._id }).sort({ fecha: -1, createdAt: -1 }).lean();
  return { mascota: mascotaPublica(mascota), aplicaciones: lista.map(publica) };
}

async function registrar(alcance, actor, datos) {
  const sucursal = sucursalDeEscritura(alcance);
  const mascota = await cargarMascota(datos.mascota);
  if (!mascota.activa) throw solicitudInvalida('La mascota está dada de baja');
  const hoy = diaLocal();
  fechaValida(datos.fecha, 'Fecha');
  if (datos.fecha > hoy) throw solicitudInvalida('La fecha de aplicación no puede ser futura');
  if (datos.proximaFecha) {
    fechaValida(datos.proximaFecha, 'Próxima dosis');
    if (datos.proximaFecha <= datos.fecha) throw solicitudInvalida('La próxima dosis debe ser después de la aplicación');
  }
  let nombre = (datos.nombre || '').trim();
  if (datos.producto) {
    const p = await Producto.findById(aId(datos.producto)).select('nombre').lean();
    if (!p) throw noEncontrado('Producto no encontrado');
    if (!nombre) nombre = p.nombre;
  }
  if (!nombre) throw solicitudInvalida('Indica la vacuna o el desparasitante');

  const doc = new Aplicacion({
    mascota: mascota._id, cliente: mascota.cliente, sucursal, tipo: datos.tipo, fecha: datos.fecha,
    producto: datos.producto || undefined, nombre, lote: datos.lote || undefined, peso: datos.peso ?? undefined,
    proximaFecha: datos.proximaFecha || undefined, aplicadoPor: datos.aplicadoPor || undefined, notas: datos.notas || undefined,
    usuario: actor._id
  });

  try {
    await doc.validate(); // antes de tocar recordatorios
  } catch (error) {
    throw solicitudInvalida(Object.values(error.errors || {})[0]?.message || 'Datos inválidos');
  }

  // La dosis anterior de lo mismo ya se cumplió: su recordatorio abierto queda «hecho»
  const anteriores = await Aplicacion.find({ mascota: mascota._id, nombre, anulada: false, recordatorio: { $exists: true } }).select('recordatorio').lean();
  if (anteriores.length) {
    await Recordatorio.updateMany(
      { _id: { $in: anteriores.map(a => a.recordatorio) }, estado: { $in: ABIERTOS } },
      { $set: { estado: 'hecho', terminadoEn: new Date() } }
    ).setOptions({ sinAlcance: true });
  }

  if (doc.proximaFecha) {
    const r = await recordatorios.crear(alcance, actor, {
      cliente: mascota.cliente, mascota: mascota._id, tipo: doc.tipo === 'vacuna' ? 'vacuna' : 'desparasitante',
      descripcion: `${NOMBRE_TIPO[doc.tipo]}: ${nombre}`.slice(0, 150), producto: doc.producto, fecha: doc.proximaFecha
    });
    doc.recordatorio = r.id;
  }
  await doc.save();
  if (doc.peso) await Mascota.updateOne({ _id: mascota._id }, { $set: { peso: doc.peso } });
  await auditoria.registrar({ usuario: actor._id, accion: 'carnet.registrar', entidad: 'Aplicacion', entidadId: doc._id, sucursal, despues: { mascota: mascota._id, tipo: doc.tipo, nombre, fecha: doc.fecha } });
  return publica(doc.toObject());
}

// Anular (capturada por error): se conserva en el historial tachada y se cancela su recordatorio abierto
async function anular(actor, id, motivo) {
  const doc = await Aplicacion.findById(aId(id));
  if (!doc) throw noEncontrado('Registro no encontrado');
  if (doc.anulada) throw conflicto('Ya está anulada', 'APLICACION_ANULADA');
  doc.anulada = true;
  doc.motivoAnulacion = motivo;
  await doc.save();
  if (doc.recordatorio) {
    await Recordatorio.updateOne({ _id: doc.recordatorio, estado: { $in: ABIERTOS } }, { $set: { estado: 'cancelado', terminadoEn: new Date() } }).setOptions({ sinAlcance: true });
  }
  await auditoria.registrar({ usuario: actor._id, accion: 'carnet.anular', entidad: 'Aplicacion', entidadId: doc._id, sucursal: doc.sucursal, motivo });
  return publica(doc.toObject());
}

async function crearEnlace(actor, mascotaId) {
  const mascota = await cargarMascota(mascotaId);
  const enlace = firmar(AUDIENCIA, { m: String(mascota._id) }, VIGENCIA_DIAS);
  await auditoria.registrar({ usuario: actor._id, accion: 'carnet.compartir', entidad: 'Mascota', entidadId: mascota._id });
  return enlace;
}

// Vista pública: datos de la mascota y aplicaciones vigentes; sin teléfono ni datos internos
async function verPublico(token) {
  const datos = verificar(AUDIENCIA, token, NO_VALIDO);
  if (!mongoose.isValidObjectId(datos.m)) throw noEncontrado(NO_VALIDO);
  const m = await Mascota.findById(datos.m).lean();
  if (!m) throw noEncontrado(NO_VALIDO);
  const cliente = await Cliente.findById(m.cliente).select('nombre').lean();
  const lista = await Aplicacion.find({ mascota: m._id, anulada: false }).sort({ fecha: -1, createdAt: -1 }).lean();
  return {
    mascota: {
      nombre: m.nombre, especie: m.especie, raza: m.raza || '', sexo: m.sexo || '', tamano: m.tamano || '', color: m.color || '',
      esterilizada: Boolean(m.esterilizada), nacimiento: m.nacimiento || null, peso: m.peso ?? null
    },
    propietario: cliente?.nombre || '',
    aplicaciones: lista.map(a => ({ tipo: a.tipo, fecha: a.fecha, nombre: a.nombre, lote: a.lote || '', peso: a.peso ?? null, proximaFecha: a.proximaFecha || null, aplicadoPor: a.aplicadoPor || '' })),
    vence: new Date(datos.exp * 1000)
  };
}

module.exports = { obtener, registrar, anular, crearEnlace, verPublico, VIGENCIA_DIAS };
