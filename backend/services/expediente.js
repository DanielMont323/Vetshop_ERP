// Expediente clínico de la mascota: visitas (cómo llegó, motivo, peso, indicaciones, quién atendió) y una
// línea de tiempo con todo lo suyo: visitas, carnet (vacunas y desparasitaciones), recetas y compras.
// - Compras: las ventas marcadas para esta mascota; si el cliente tiene una sola mascota, también las no marcadas.
// - Recetas: las del mismo paciente (nombre) con el teléfono del cliente.
const mongoose = require('mongoose');
const Visita = require('../models/Visita');
const Mascota = require('../models/Mascota');
const Cliente = require('../models/Cliente');
const Aplicacion = require('../models/Aplicacion');
const Venta = require('../models/Venta');
const Receta = require('../models/Receta');
const ServicioEstetica = require('../models/ServicioEstetica');
const { sucursalDeEscritura } = require('../helpers/alcance');
const { solicitudInvalida, noEncontrado, conflicto } = require('../helpers/errores');
const { escaparRegex } = require('../helpers/texto');
const { publica: mascotaPublica } = require('./mascotas');
const auditoria = require('./auditoria');

const aId = id => new mongoose.Types.ObjectId(String(id));
const LIMITE = 200;

const visitaPublica = v => ({
  id: v._id, mascota: v.mascota, sucursal: v.sucursal, fecha: v.fecha, motivo: v.motivo, condicion: v.condicion || '',
  peso: v.peso ?? null, observaciones: v.observaciones || '', indicaciones: v.indicaciones || '',
  fechaProbableParto: v.fechaProbableParto || null, atendio: v.atendio, anulada: Boolean(v.anulada), motivoAnulacion: v.motivoAnulacion || ''
});

async function cargarMascota(id) {
  const m = await Mascota.findById(aId(id)).lean();
  if (!m) throw noEncontrado('Mascota no encontrada');
  return m;
}

async function registrarVisita(alcance, actor, datos) {
  const sucursal = sucursalDeEscritura(alcance);
  const mascota = await cargarMascota(datos.mascota);
  if (!mascota.activa) throw solicitudInvalida('La mascota está dada de baja');
  const fecha = datos.fecha ? new Date(datos.fecha) : new Date();
  if (Number.isNaN(fecha.getTime())) throw solicitudInvalida('Fecha inválida');
  if (fecha.getTime() > Date.now() + 5 * 60000) throw solicitudInvalida('La visita no puede ser en el futuro');
  if (datos.fechaProbableParto && datos.motivo !== 'gestacion') throw solicitudInvalida('La fecha probable de parto es solo para gestación');
  const doc = new Visita({
    mascota: mascota._id, cliente: mascota.cliente, sucursal, fecha, motivo: datos.motivo,
    condicion: datos.condicion || undefined, peso: datos.peso ?? undefined, observaciones: datos.observaciones || undefined,
    indicaciones: datos.indicaciones || undefined, fechaProbableParto: datos.fechaProbableParto || undefined,
    atendio: (datos.atendio || actor.nombre).trim(), usuario: actor._id
  });
  try {
    await doc.save();
  } catch (error) {
    if (error.name === 'ValidationError') throw solicitudInvalida(Object.values(error.errors)[0].message);
    throw error;
  }
  if (doc.peso) await Mascota.updateOne({ _id: mascota._id }, { $set: { peso: doc.peso } });
  await auditoria.registrar({ usuario: actor._id, accion: 'expediente.visita', entidad: 'Visita', entidadId: doc._id, sucursal, despues: { mascota: mascota._id, motivo: doc.motivo } });
  return visitaPublica(doc.toObject());
}

async function anularVisita(actor, id, motivo) {
  const doc = await Visita.findById(aId(id));
  if (!doc) throw noEncontrado('Visita no encontrada');
  if (doc.anulada) throw conflicto('Ya está anulada', 'VISITA_ANULADA');
  doc.anulada = true;
  doc.motivoAnulacion = motivo;
  await doc.save();
  await auditoria.registrar({ usuario: actor._id, accion: 'expediente.anular_visita', entidad: 'Visita', entidadId: doc._id, sucursal: doc.sucursal, motivo });
  return visitaPublica(doc.toObject());
}

const digitos = t => String(t || '').replace(/[^0-9]/g, '').slice(-10);

async function recetasDe(mascota, cliente) {
  const telefonos = [...new Set([digitos(cliente.whatsapp), digitos(cliente.telefono)].filter(t => t.length === 10))];
  if (!telefonos.length) return [];
  const lista = await Receta.find({ 'paciente.nombre': new RegExp(`^${escaparRegex(mascota.nombre.trim())}$`, 'i'), estado: { $ne: 'cancelada' } })
    .setOptions({ sinAlcance: true }).sort({ fechaReceta: -1 }).limit(LIMITE).lean();
  return lista.filter(r => telefonos.includes(digitos(r.propietario.telefono)));
}

async function ventasDe(mascota) {
  const unica = (await Mascota.countDocuments({ cliente: mascota.cliente, activa: true })) <= 1;
  const filtro = { estado: 'cobrada', ...(unica ? { cliente: mascota.cliente, $or: [{ mascota: mascota._id }, { mascota: { $exists: false } }] } : { mascota: mascota._id }) };
  return Venta.find(filtro).setOptions({ sinAlcance: true }).select('serie folio fecha total partidas.nombre partidas.cantidad partidas.unidad mascota').sort({ fecha: -1 }).limit(LIMITE).lean();
}

// La fecha de un día 'AAAA-MM-DD' se ubica a mediodía de Tepic para ordenarla junto con las demás
const deDia = ymd => new Date(`${ymd}T19:00:00Z`);

async function obtener(mascotaId) {
  const mascota = await cargarMascota(mascotaId);
  const cliente = await Cliente.findById(mascota.cliente).select('nombre whatsapp telefono').lean();
  const [visitas, aplicaciones, recetas, ventas, esteticas] = await Promise.all([
    Visita.find({ mascota: mascota._id }).sort({ fecha: -1 }).limit(LIMITE).lean(),
    Aplicacion.find({ mascota: mascota._id, anulada: false }).sort({ fecha: -1 }).limit(LIMITE).lean(),
    cliente ? recetasDe(mascota, cliente) : [],
    ventasDe(mascota),
    ServicioEstetica.find({ mascota: mascota._id }).sort({ fecha: -1 }).limit(LIMITE).lean()
  ]);
  const linea = [
    ...visitas.map(v => ({ tipo: 'visita', id: v._id, fecha: v.fecha, visita: visitaPublica(v) })),
    ...aplicaciones.map(a => ({
      tipo: a.tipo, id: a._id, fecha: deDia(a.fecha), titulo: a.nombre,
      detalle: [a.lote && `Lote ${a.lote}`, a.peso && `${a.peso / 1000} kg`, a.proximaFecha && `próxima ${a.proximaFecha}`].filter(Boolean).join(' · ')
    })),
    ...esteticas.map(s => ({
      tipo: 'estetica', id: s._id, fecha: s.fecha, titulo: s.servicios.join(', '),
      detalle: [s.estadoPelo && `pelo ${s.estadoPelo}`, s.comportamiento, ...(s.hallazgos || []).map(h => h.replace('_', ' ')), s.condicion, `atendió ${s.atendio}`].filter(Boolean).join(' · ')
    })),
    ...recetas.map(r => ({
      tipo: 'receta', id: r._id, fecha: r.fechaReceta, titulo: `Receta R-${r.folio} · ${r.medico.nombre}`,
      detalle: r.partidas.map(p => p.nombre).join(', ')
    })),
    ...ventas.map(v => ({
      tipo: 'compra', id: v._id, fecha: v.fecha, titulo: `Compra ${v.serie}-${v.folio}`, total: v.total, marcada: Boolean(v.mascota),
      detalle: v.partidas.map(p => p.nombre).join(', ')
    }))
  ].sort((x, y) => new Date(y.fecha) - new Date(x.fecha));
  return { mascota: mascotaPublica(mascota), propietario: cliente?.nombre || '', linea };
}

module.exports = { registrarVisita, anularVisita, obtener };
