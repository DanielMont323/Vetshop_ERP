// Estética: agenda de citas por sucursal y registro de cada servicio (cómo llegó la mascota, qué se le hizo,
// quién la atendió). La cita programa un recordatorio de WhatsApp un día antes; al registrar el servicio se
// puede agendar la próxima. Los servicios se cobran en la caja como productos de categoría «servicio».
const mongoose = require('mongoose');
const CitaEstetica = require('../models/CitaEstetica');
const ServicioEstetica = require('../models/ServicioEstetica');
const Mascota = require('../models/Mascota');
const Cliente = require('../models/Cliente');
const Recordatorio = require('../models/Recordatorio');
const { conAlcance, sucursalDeEscritura } = require('../helpers/alcance');
const { solicitudInvalida, noEncontrado, conflicto } = require('../helpers/errores');
const { deHoraLocal, diaLocal, rangoDias } = require('../helpers/fechas');
const recordatorios = require('./recordatorios');
const auditoria = require('./auditoria');

const aId = id => new mongoose.Types.ObjectId(String(id));
const RE_FECHA_HORA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const ABIERTOS = ['pendiente', 'avisado'];

// 'AAAA-MM-DDTHH:mm' en hora de Tepic → instante UTC
function deFechaHora(texto) {
  const m = RE_FECHA_HORA.exec(texto || '');
  if (!m) throw solicitudInvalida('Fecha y hora: AAAA-MM-DDTHH:mm');
  const [a, mes, d, h, min] = m.slice(1).map(Number);
  if (h > 23 || min > 59) throw solicitudInvalida('Hora inválida');
  return deHoraLocal(a, mes, d, h, min);
}

async function cargarMascota(id) {
  const m = await Mascota.findById(aId(id)).lean();
  if (!m) throw noEncontrado('Mascota no encontrada');
  if (!m.activa) throw solicitudInvalida('La mascota está dada de baja');
  return m;
}

const limpiarServicios = lista => [...new Set((lista || []).map(s => String(s).trim()).filter(Boolean))];

const citaPublica = (c, refs = {}) => {
  const m = refs.mascotas?.get(String(c.mascota));
  const cl = refs.clientes?.get(String(c.cliente));
  return {
    id: c._id, sucursal: c.sucursal, fechaHora: c.fechaHora, servicios: c.servicios, notas: c.notas || '', estado: c.estado,
    registro: c.registro || null,
    mascota: m ? { id: m._id, nombre: m.nombre, especie: m.especie, raza: m.raza || '', tamano: m.tamano || '' } : { id: c.mascota },
    cliente: cl ? { id: cl._id, nombre: cl.nombre, whatsapp: cl.whatsapp || '', telefono: cl.telefono || '' } : { id: c.cliente }
  };
};

async function conReferencias(citas) {
  const ids = campo => [...new Set(citas.map(c => String(c[campo])))].map(aId);
  const [mascotas, clientes] = await Promise.all([
    Mascota.find({ _id: { $in: ids('mascota') } }).select('nombre especie raza tamano').lean(),
    Cliente.find({ _id: { $in: ids('cliente') } }).select('nombre whatsapp telefono').lean()
  ]);
  const refs = { mascotas: new Map(mascotas.map(m => [String(m._id), m])), clientes: new Map(clientes.map(c => [String(c._id), c])) };
  return citas.map(c => citaPublica(c, refs));
}

const descripcionCita = servicios => `Estética${servicios.length ? `: ${servicios.join(', ')}` : ''}`.slice(0, 150);

async function agenda(alcance, { desde, hasta }) {
  const { inicio, fin } = rangoDias(desde, hasta || desde);
  const citas = await CitaEstetica.find(conAlcance({ fechaHora: { $gte: inicio, $lt: fin } }, alcance)).sort({ fechaHora: 1 }).limit(500).lean();
  return conReferencias(citas);
}

// Crea la cita y su recordatorio (un día antes) en la sucursal activa
async function nuevaCita(alcance, actor, { mascota: mascotaId, fechaHora, servicios, notas }) {
  const mascota = await cargarMascota(mascotaId);
  const cuando = deFechaHora(fechaHora);
  if (cuando.getTime() < Date.now() - 60 * 60000) throw solicitudInvalida('La cita no puede ser en el pasado');
  const lista = limpiarServicios(servicios);
  const sucursal = sucursalDeEscritura(alcance);
  const r = await recordatorios.crear(alcance, actor, {
    cliente: mascota.cliente, mascota: mascota._id, tipo: 'cita', descripcion: descripcionCita(lista), fecha: diaLocal(cuando), diasAntes: 1
  });
  const cita = await CitaEstetica.create({
    sucursal, cliente: mascota.cliente, mascota: mascota._id, fechaHora: cuando, servicios: lista, notas: notas || undefined,
    recordatorio: r.id, creadoPor: actor._id
  });
  await auditoria.registrar({ usuario: actor._id, accion: 'estetica.agendar', entidad: 'CitaEstetica', entidadId: cita._id, sucursal, despues: { mascota: mascota._id, fechaHora: cuando } });
  return cita;
}

async function crearCita(alcance, actor, datos) {
  const cita = await nuevaCita(alcance, actor, datos);
  return (await conReferencias([cita.toObject()]))[0];
}

async function cerrarRecordatorio(id, estado) {
  if (!id) return;
  await Recordatorio.updateOne({ _id: id, estado: { $in: ABIERTOS } }, { $set: { estado, terminadoEn: new Date() } }).setOptions({ sinAlcance: true });
}

// Reprogramar (fecha y hora), cambiar servicios o notas, cancelar o marcar que no vino
async function actualizarCita(alcance, actor, id, cambios) {
  const cita = await CitaEstetica.findOne(conAlcance({ _id: aId(id) }, alcance));
  if (!cita) throw noEncontrado('Cita no encontrada');
  if (cita.estado !== 'agendada') throw conflicto(`La cita ya está ${cita.estado.replace('_', ' ')}`, 'CITA_CERRADA');
  if (cambios.servicios !== undefined) cita.servicios = limpiarServicios(cambios.servicios);
  if (cambios.notas !== undefined) cita.notas = cambios.notas || undefined;
  if (cambios.fechaHora !== undefined) {
    cita.fechaHora = deFechaHora(cambios.fechaHora);
    if (cita.fechaHora.getTime() < Date.now() - 60 * 60000) throw solicitudInvalida('La cita no puede ser en el pasado');
  }
  if (cita.recordatorio && (cambios.fechaHora !== undefined || cambios.servicios !== undefined)) {
    const r = await Recordatorio.findById(cita.recordatorio).setOptions({ sinAlcance: true }).lean();
    if (r && ABIERTOS.includes(r.estado)) {
      await recordatorios.actualizar(alcance, actor, r._id, {
        descripcion: descripcionCita(cita.servicios), ...(cambios.fechaHora !== undefined && { fecha: diaLocal(cita.fechaHora) })
      });
    }
  }
  if (cambios.estado) {
    cita.estado = cambios.estado;
    await cerrarRecordatorio(cita.recordatorio, 'cancelado');
    await auditoria.registrar({ usuario: actor._id, accion: `estetica.${cambios.estado}`, entidad: 'CitaEstetica', entidadId: cita._id, sucursal: cita.sucursal });
  }
  await cita.save();
  return (await conReferencias([cita.toObject()]))[0];
}

const registroPublico = s => ({
  id: s._id, sucursal: s.sucursal, mascota: s.mascota, cita: s.cita || null, fecha: s.fecha, servicios: s.servicios,
  estadoPelo: s.estadoPelo || '', comportamiento: s.comportamiento || '', hallazgos: s.hallazgos || [], condicion: s.condicion || '',
  peso: s.peso ?? null, observaciones: s.observaciones || '', atendio: s.atendio, proximaCita: s.proximaCita || null
});

// Registrar el servicio. Con `cita` la marca atendida; con `proximaCita` agenda la siguiente.
async function registrar(alcance, actor, datos) {
  const sucursal = sucursalDeEscritura(alcance);
  const mascota = await cargarMascota(datos.mascota);
  let cita = null;
  if (datos.cita) {
    cita = await CitaEstetica.findOne(conAlcance({ _id: aId(datos.cita) }, alcance));
    if (!cita) throw noEncontrado('Cita no encontrada');
    if (!cita.mascota.equals(mascota._id)) throw solicitudInvalida('La cita es de otra mascota');
    if (cita.estado !== 'agendada') throw conflicto(`La cita ya está ${cita.estado.replace('_', ' ')}`, 'CITA_CERRADA');
  }
  const doc = new ServicioEstetica({
    sucursal, cliente: mascota.cliente, mascota: mascota._id, cita: cita?._id, fecha: new Date(),
    servicios: limpiarServicios(datos.servicios), estadoPelo: datos.estadoPelo || '', comportamiento: datos.comportamiento || '',
    hallazgos: [...new Set(datos.hallazgos || [])], condicion: datos.condicion || undefined, peso: datos.peso ?? undefined,
    observaciones: datos.observaciones || undefined, atendio: (datos.atendio || actor.nombre).trim(), usuario: actor._id
  });
  try {
    await doc.validate();
  } catch (error) {
    throw solicitudInvalida(Object.values(error.errors || {})[0]?.message || 'Datos inválidos');
  }
  // matchedData deja `proximaCita: {}` aunque no se mande: solo se agenda si trae fecha y hora
  if (datos.proximaCita?.fechaHora) {
    const proxima = await nuevaCita(alcance, actor, { mascota: mascota._id, fechaHora: datos.proximaCita.fechaHora, servicios: datos.proximaCita.servicios || doc.servicios });
    doc.proximaCita = proxima._id;
  }
  await doc.save();
  if (cita) {
    cita.estado = 'atendida';
    cita.registro = doc._id;
    await cita.save();
    await cerrarRecordatorio(cita.recordatorio, 'hecho');
  }
  if (doc.peso) await Mascota.updateOne({ _id: mascota._id }, { $set: { peso: doc.peso } });
  await auditoria.registrar({ usuario: actor._id, accion: 'estetica.registrar', entidad: 'ServicioEstetica', entidadId: doc._id, sucursal, despues: { mascota: mascota._id, servicios: doc.servicios } });
  return registroPublico(doc.toObject());
}

async function historial(mascotaId) {
  const lista = await ServicioEstetica.find({ mascota: aId(mascotaId) }).sort({ fecha: -1 }).limit(200).lean();
  return lista.map(registroPublico);
}

module.exports = { agenda, crearCita, actualizarCita, registrar, historial, registroPublico };
