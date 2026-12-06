// Autorización a distancia.
//
//  1. Quien opera (cajero, almacén) manda la operación que quiere hacer: { tipo, datos }.
//     El servidor calcula su HUELLA (los datos clave) y arma el detalle que verá el dueño a partir de la BD,
//     no de lo que escriba el cajero.
//  2. El dueño, desde su sesión (celular), la aprueba con SU PIN o la rechaza.
//  3. Quien opera repite la operación con `autorizacion: { solicitud: id }`. verificarPin la consume:
//     misma sucursal, mismo solicitante, misma huella, vigente, y cada permiso una sola vez.
const crypto = require('crypto');
const mongoose = require('mongoose');
const SolicitudAutorizacion = require('../models/SolicitudAutorizacion');
const Venta = require('../models/Venta');
const AbonoCliente = require('../models/AbonoCliente');
const Traspaso = require('../models/Traspaso');
const Turno = require('../models/Turno');
const ConteoFisico = require('../models/ConteoFisico');
const Producto = require('../models/Producto');
const Cliente = require('../models/Cliente');
const Sucursal = require('../models/Sucursal');
const { tienePermiso } = require('../config/permisos');
const { formatear } = require('../helpers/dinero');
const { baseATexto } = require('../helpers/cantidades');
const { conAlcance, sucursalDeEscritura } = require('../helpers/alcance');
const { rangoDias, diaLocal } = require('../helpers/fechas');
const { ErrorApp, solicitudInvalida, sinPermiso, noEncontrado, conflicto } = require('../helpers/errores');
const auditoria = require('./auditoria');

const MINUTOS_PARA_RESPONDER = 10;
const MINUTOS_PARA_USAR = 10;
const MAX_PENDIENTES_POR_USUARIO = 5;

const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', credito: 'Crédito', puntos: 'Puntos' };
const $ = c => (Number.isSafeInteger(c) ? formatear(c) : '—');
const aId = v => new mongoose.Types.ObjectId(String(v));

// Qué datos forman la huella de cada operación (lo demás no cuenta). Listas: [campo, [subcampos]].
const TIPOS = {
  'venta.cobrar': {
    permisos: ['autorizar:descuento', 'autorizar:credito_excedido'],
    campos: ['claveOperacion', 'cliente', ['partidas', ['producto', 'cantidad', 'descuentoPorcentaje', 'descuentoMonto', 'descuentoMotivo']], ['pagos', ['metodo', 'monto']]]
  },
  'venta.cancelar': { permisos: ['autorizar:cancelacion'], campos: ['id', 'motivo'] },
  'venta.forma_pago': { permisos: ['autorizar:cambio_forma_pago'], campos: ['id', 'motivo', ['pagos', ['metodo', 'monto']]] },
  'abono.cancelar': { permisos: ['autorizar:cancelacion'], campos: ['id', 'motivo'] },
  ajuste: { permisos: ['autorizar:ajuste_inventario'], campos: ['tipo', 'producto', 'cantidad', 'motivo', 'nota', 'lote', 'caducidad', 'costoUnitario', 'capa'] },
  'conteo.aplicar': { permisos: ['autorizar:ajuste_inventario'], campos: ['id', 'noContadosEnCero'] },
  'traspaso.diferencia': { permisos: ['autorizar:ajuste_inventario'], campos: ['id', 'nota'] },
  'turno.retiro': { permisos: ['autorizar:retiro_efectivo'], campos: ['id', 'tipo', 'monto', 'concepto', 'motivo'], defectos: { tipo: 'retiro' } },
  'turno.cerrar': { permisos: ['autorizar:diferencia_corte'], campos: ['id', 'justificacion'] }
};

// Texto normalizado (vacío → se omite) para que cliente y servidor lleguen a la misma huella
function hoja(v) {
  if (v === undefined || v === null || v === false) return undefined;
  const t = String(v).trim();
  return t === '' ? undefined : t;
}

function huellaDe(tipo, datos = {}) {
  const def = TIPOS[tipo];
  if (!def) throw solicitudInvalida('Tipo de autorización desconocido');
  const valor = c => datos[c] ?? def.defectos?.[c];
  const partes = def.campos.map(c => {
    if (!Array.isArray(c)) return [c, hoja(valor(c))];
    const [lista, subcampos] = c;
    const items = Array.isArray(datos[lista]) ? datos[lista] : [];
    return [lista, items.map(it => subcampos.map(s => hoja(it?.[s]) ?? ''))];
  });
  return crypto.createHash('sha256').update(JSON.stringify([tipo, partes])).digest('hex');
}

// ---- Lo que lee el dueño (siempre desde la BD) ----
async function nombreCliente(id) {
  if (!id || !mongoose.isValidObjectId(id)) return 'Público en general';
  return (await Cliente.findById(id).select('nombre').lean())?.nombre || 'Cliente';
}

const DESCRIBIR = {
  async 'venta.cobrar'(d) {
    const total = (d.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
    const credito = (d.pagos || []).filter(p => p.metodo === 'credito').reduce((s, p) => s + (Number(p.monto) || 0), 0);
    const ids = (d.partidas || []).map(p => p.producto).filter(id => mongoose.isValidObjectId(id));
    const productos = new Map((await Producto.find({ _id: { $in: ids } }).select('nombre unidad').lean()).map(p => [String(p._id), p]));
    const renglones = [`Cliente: ${await nombreCliente(d.cliente)}`, `Total a cobrar: ${$(total)}`];
    for (const p of d.partidas || []) {
      if (!p.descuentoPorcentaje && !p.descuentoMonto) continue;
      const prod = productos.get(String(p.producto));
      const cuanto = p.descuentoPorcentaje ? `${Number(p.descuentoPorcentaje) / 100} %` : $(Number(p.descuentoMonto));
      renglones.push(`Descuento ${cuanto} en ${prod?.nombre || 'producto'} (${baseATexto(Number(p.cantidad) || 0, prod?.unidad)})${p.descuentoMotivo ? ` · ${p.descuentoMotivo}` : ''}`);
    }
    if (credito) renglones.push(`A crédito: ${$(credito)}`);
    return { titulo: 'Autorizar venta', detalle: renglones };
  },
  async 'venta.cancelar'(d, sucursal) {
    const v = await Venta.findOne({ _id: aId(d.id), sucursal }).select('serie folio total cliente estado').lean();
    if (!v) throw noEncontrado('Venta no encontrada');
    return { titulo: `Cancelar venta ${v.serie}-${v.folio}`, detalle: [`Total: ${$(v.total)}`, `Cliente: ${await nombreCliente(v.cliente)}`, `Motivo: ${d.motivo || '—'}`] };
  },
  async 'venta.forma_pago'(d, sucursal) {
    const v = await Venta.findOne({ _id: aId(d.id), sucursal }).select('serie folio total pagos').lean();
    if (!v) throw noEncontrado('Venta no encontrada');
    const texto = pagos => (pagos || []).map(p => `${METODOS[p.metodo] || p.metodo} ${$(Number(p.monto))}`).join(' + ');
    return { titulo: `Cambiar forma de pago de ${v.serie}-${v.folio}`, detalle: [`Total: ${$(v.total)}`, `Antes: ${texto(v.pagos)}`, `Ahora: ${texto(d.pagos)}`, `Motivo: ${d.motivo || '—'}`] };
  },
  async 'abono.cancelar'(d, sucursal) {
    const a = await AbonoCliente.findOne({ _id: aId(d.id), sucursal }).select('serie folio monto cliente').lean();
    if (!a) throw noEncontrado('Abono no encontrado');
    return { titulo: `Cancelar abono ${a.serie}-${a.folio}`, detalle: [`Monto: ${$(a.monto)}`, `Cliente: ${await nombreCliente(a.cliente)}`, `Motivo: ${d.motivo || '—'}`] };
  },
  async ajuste(d) {
    const p = mongoose.isValidObjectId(d.producto) ? await Producto.findById(d.producto).select('nombre unidad').lean() : null;
    if (!p) throw noEncontrado('Producto no encontrado');
    const entrada = d.tipo === 'entrada';
    const renglones = [`${p.nombre}: ${entrada ? '+' : '−'}${baseATexto(Number(d.cantidad) || 0, p.unidad)} ${p.unidad === 'kg' ? 'kg' : 'pzas'}`, `Motivo: ${d.motivo || '—'}`];
    if (d.lote) renglones.push(`Lote: ${d.lote}`);
    if (entrada && d.costoUnitario !== undefined) renglones.push(`Costo unitario: ${$(Number(d.costoUnitario))}`);
    if (d.nota) renglones.push(`Nota: ${d.nota}`);
    return { titulo: `Ajuste de inventario (${entrada ? 'entrada' : 'salida'})`, detalle: renglones };
  },
  async 'conteo.aplicar'(d, sucursal) {
    const c = await ConteoFisico.findOne({ _id: aId(d.id), sucursal }).select('folio renglones').lean();
    if (!c) throw noEncontrado('Conteo no encontrado');
    const conDiferencia = c.renglones.filter(r => r.contado !== null && r.contado !== undefined && r.contado !== r.esperado).length;
    const sinContar = c.renglones.filter(r => r.contado === null || r.contado === undefined).length;
    return {
      titulo: `Aplicar conteo físico #${c.folio}`,
      detalle: [`${c.renglones.length} productos, ${conDiferencia} con diferencia`, sinContar ? `${sinContar} sin contar${d.noContadosEnCero ? ' (se toman como 0)' : ' (no se tocan)'}` : 'Todos contados']
    };
  },
  async 'traspaso.diferencia'(d, sucursal) {
    const t = await Traspaso.findOne({ _id: aId(d.id), $or: [{ origen: sucursal }, { destino: sucursal }] }).select('folio origen destino').lean();
    if (!t) throw noEncontrado('Traspaso no encontrado');
    const nombres = new Map((await Sucursal.find({ _id: { $in: [t.origen, t.destino] } }).select('nombre').lean()).map(s => [String(s._id), s.nombre]));
    return { titulo: `Faltante del traspaso T-${t.folio}`, detalle: [`De ${nombres.get(String(t.origen))} a ${nombres.get(String(t.destino))}`, `Nota: ${d.nota || '—'}`] };
  },
  async 'turno.retiro'(d, sucursal) {
    const t = await Turno.findOne({ _id: aId(d.id), sucursal }).select('caja').lean();
    if (!t) throw noEncontrado('Turno no encontrado');
    const gasto = d.tipo === 'gasto';
    return { titulo: gasto ? 'Gasto de caja arriba del tope' : 'Retiro de efectivo', detalle: [`Caja ${t.caja}: ${$(Number(d.monto))}`, d.concepto ? `Concepto: ${d.concepto}` : null, d.motivo ? `Motivo: ${d.motivo}` : null].filter(Boolean) };
  },
  async 'turno.cerrar'(d, sucursal) {
    const t = await Turno.findOne({ _id: aId(d.id), sucursal }).select('caja conteo').lean();
    if (!t) throw noEncontrado('Turno no encontrado');
    const dif = t.conteo?.diferencias || {};
    const renglones = Object.entries(dif).filter(([, v]) => v).map(([m, v]) => `${METODOS[m] || m}: ${v > 0 ? 'sobran' : 'faltan'} ${$(Math.abs(v))}`);
    return { titulo: `Cerrar turno de la caja ${t.caja} con diferencia`, detalle: [...renglones, `Justificación: ${d.justificacion || '—'}`] };
  }
};

function publica(s) {
  return {
    id: s._id, sucursal: s.sucursal, sucursalNombre: s.sucursalNombre, solicitante: s.solicitante, solicitanteNombre: s.solicitanteNombre,
    tipo: s.tipo, titulo: s.titulo, detalle: s.detalle, estado: s.estado, vence: s.vence, creada: s.createdAt,
    resueltaPorNombre: s.resueltaPorNombre || null, resueltaEn: s.resueltaEn || null, motivoRechazo: s.motivoRechazo || null,
    usadaEn: s.usadaEn || null
  };
}

const vencida = s => s.vence < new Date();
const estadoVisible = s => (['pendiente', 'aprobada'].includes(s.estado) && vencida(s) ? 'vencida' : s.estado);

async function crear(alcance, actor, { tipo, datos }) {
  const sucursal = sucursalDeEscritura(alcance);
  if (!TIPOS[tipo]) throw solicitudInvalida('Tipo de autorización desconocido');
  const pendientes = await SolicitudAutorizacion.countDocuments({ solicitante: actor._id, estado: 'pendiente', vence: { $gt: new Date() } });
  if (pendientes >= MAX_PENDIENTES_POR_USUARIO) throw conflicto('Tienes varias solicitudes esperando respuesta: espera o retíralas', 'DEMASIADAS_SOLICITUDES');
  const { titulo, detalle } = await DESCRIBIR[tipo](datos || {}, sucursal);
  const s = await SolicitudAutorizacion.create({
    sucursal, solicitante: actor._id, solicitanteNombre: actor.nombre, tipo, permisos: TIPOS[tipo].permisos,
    huella: huellaDe(tipo, datos), titulo, detalle, vence: new Date(Date.now() + MINUTOS_PARA_RESPONDER * 60000)
  });
  return publica(s.toObject());
}

// Quien la pidió ve la suya; el dueño, cualquiera
async function obtener(actor, id) {
  if (!mongoose.isValidObjectId(id)) throw noEncontrado('Solicitud no encontrada');
  const s = await SolicitudAutorizacion.findById(id).lean();
  if (!s || (actor.rol !== 'dueno' && !s.solicitante.equals(actor._id))) throw noEncontrado('Solicitud no encontrada');
  return publica({ ...s, estado: estadoVisible(s) });
}

// Pendientes vigentes que el usuario puede aprobar (el dueño: de todas las sucursales del alcance)
async function pendientes(alcance, actor) {
  const s = await SolicitudAutorizacion.find(conAlcance({ estado: 'pendiente', vence: { $gt: new Date() } }, alcance)).sort({ createdAt: 1 }).limit(50).lean();
  const lista = s.filter(x => x.permisos.some(p => tienePermiso(actor.rol, p)));
  const nombres = new Map((await Sucursal.find({ _id: { $in: lista.map(x => x.sucursal) } }).select('nombre').lean()).map(x => [String(x._id), x.nombre]));
  return lista.map(x => publica({ ...x, sucursalNombre: nombres.get(String(x.sucursal)) }));
}

// Estados que ve el dueño en el historial (vencida = pendiente o aprobada a la que se le pasó el tiempo)
const ESTADOS_HISTORIAL = ['pendiente', 'aprobada', 'usada', 'rechazada', 'retirada', 'vencida'];
function filtroEstado(estado, ahora) {
  if (estado === 'pendiente' || estado === 'aprobada') return { estado, vence: { $gt: ahora } };
  if (estado === 'vencida') return { estado: { $in: ['pendiente', 'aprobada'] }, vence: { $lte: ahora } };
  return { estado };
}

// Historial para el dueño: todas las solicitudes del rango (por fecha en que se pidieron), las más nuevas primero
async function historial(alcance, { desde, hasta, estado, pagina = 1, limite = 50 }) {
  const { inicio, fin } = rangoDias(desde || diaLocal(), hasta || desde || diaLocal());
  const ahora = new Date();
  const consulta = conAlcance({ createdAt: { $gte: inicio, $lt: fin }, ...(estado && filtroEstado(estado, ahora)) }, alcance);
  const [lista, total, porEstado] = await Promise.all([
    SolicitudAutorizacion.find(consulta).sort({ createdAt: -1, _id: -1 }).skip((pagina - 1) * limite).limit(limite).lean(),
    SolicitudAutorizacion.countDocuments(consulta),
    Promise.all(ESTADOS_HISTORIAL.map(e => SolicitudAutorizacion.countDocuments(conAlcance({ createdAt: { $gte: inicio, $lt: fin }, ...filtroEstado(e, ahora) }, alcance))))
  ]);
  const nombres = new Map((await Sucursal.find({ _id: { $in: [...new Set(lista.map(x => String(x.sucursal)))] } }).select('nombre').lean()).map(x => [String(x._id), x.nombre]));
  return {
    datos: lista.map(x => publica({ ...x, estado: estadoVisible(x), sucursalNombre: nombres.get(String(x.sucursal)) })),
    total, pagina, limite,
    resumen: Object.fromEntries(ESTADOS_HISTORIAL.map((e, i) => [e, porEstado[i]]))
  };
}

async function aprobar(actor, id, { pin }) {
  const { verificarPin } = require('./autorizaciones');
  const s = await SolicitudAutorizacion.findById(id).lean();
  if (!s) throw noEncontrado('Solicitud no encontrada');
  if (s.estado !== 'pendiente') throw conflicto(`La solicitud ya está ${s.estado}`, 'SOLICITUD_RESUELTA');
  if (vencida(s)) throw conflicto('La solicitud ya venció: que la vuelvan a pedir', 'SOLICITUD_VENCIDA');
  if (s.solicitante.equals(actor._id)) throw sinPermiso('No puedes aprobar tu propia solicitud');
  // El PIN es el de la sesión del dueño (no se escribe el usuario: así nadie aprueba a nombre de otro)
  let autorizador;
  for (const permiso of s.permisos) autorizador = await verificarPin({ usuario: actor.usuario, pin, permiso, sucursal: s.sucursal });
  const ahora = new Date();
  const actualizada = await SolicitudAutorizacion.findOneAndUpdate(
    { _id: s._id, estado: 'pendiente' },
    { $set: { estado: 'aprobada', resueltaPor: autorizador.id, resueltaPorNombre: autorizador.nombre, resueltaEn: ahora, vence: new Date(ahora.getTime() + MINUTOS_PARA_USAR * 60000) } },
    { new: true }
  ).lean();
  if (!actualizada) throw conflicto('La solicitud ya fue respondida', 'SOLICITUD_RESUELTA');
  await auditoria.registrar({ usuario: actor._id, autorizadoPor: autorizador.id, accion: 'autorizacion.aprobar', entidad: 'SolicitudAutorizacion', entidadId: s._id, sucursal: s.sucursal, despues: { tipo: s.tipo, titulo: s.titulo, detalle: s.detalle, solicitante: s.solicitanteNombre } });
  return publica(actualizada);
}

async function rechazar(actor, id, { motivo }) {
  const s = await SolicitudAutorizacion.findById(id).lean();
  if (!s) throw noEncontrado('Solicitud no encontrada');
  if (!s.permisos.some(p => tienePermiso(actor.rol, p))) throw sinPermiso('No puedes responder esta solicitud');
  const actualizada = await SolicitudAutorizacion.findOneAndUpdate(
    { _id: s._id, estado: 'pendiente' },
    { $set: { estado: 'rechazada', resueltaPor: actor._id, resueltaPorNombre: actor.nombre, resueltaEn: new Date(), motivoRechazo: motivo } },
    { new: true }
  ).lean();
  if (!actualizada) throw conflicto('La solicitud ya fue respondida', 'SOLICITUD_RESUELTA');
  await auditoria.registrar({ usuario: actor._id, accion: 'autorizacion.rechazar', entidad: 'SolicitudAutorizacion', entidadId: s._id, sucursal: s.sucursal, motivo, despues: { tipo: s.tipo, titulo: s.titulo, solicitante: s.solicitanteNombre } });
  return publica(actualizada);
}

// Quien la pidió la retira (cerró la ventana o ya no la necesita)
async function retirar(actor, id) {
  const r = await SolicitudAutorizacion.findOneAndUpdate({ _id: id, solicitante: actor._id, estado: { $in: ['pendiente', 'aprobada'] }, consumidos: { $size: 0 } }, { $set: { estado: 'retirada' } }, { new: true }).lean();
  if (!r) throw noEncontrado('Solicitud no encontrada o ya resuelta');
  return publica(r);
}

function filtroUso({ solicitud, permiso, sucursal, solicitante, operacion }) {
  return {
    _id: aId(solicitud), estado: { $in: ['aprobada', 'usada'] }, vence: { $gt: new Date() }, permisos: permiso, consumidos: { $ne: permiso },
    solicitante: solicitante, huella: huellaDe(operacion.tipo, operacion.datos), ...(sucursal && { sucursal })
  };
}

async function errorDeUso(solicitud) {
  const actual = await SolicitudAutorizacion.findById(solicitud).lean();
  if (!actual) return noEncontrado('Solicitud de autorización no encontrada');
  if (actual.estado === 'pendiente') return new ErrorApp(409, 'El dueño todavía no aprueba la solicitud', 'SOLICITUD_PENDIENTE');
  if (actual.estado === 'rechazada') return new ErrorApp(403, `El dueño rechazó la solicitud${actual.motivoRechazo ? `: ${actual.motivoRechazo}` : ''}`, 'SOLICITUD_RECHAZADA');
  if (vencida(actual)) return new ErrorApp(409, 'La autorización ya venció: pídela de nuevo', 'SOLICITUD_VENCIDA');
  return new ErrorApp(403, 'Esa autorización no corresponde a esta operación (cambió algún dato o ya se usó): pídela de nuevo', 'SOLICITUD_NO_CORRESPONDE');
}

/**
 * La usa verificarPin cuando llega `autorizacion: { solicitud }`: revisa que la aprobación sirva para esta
 * operación (misma huella, sucursal, solicitante, vigente, permiso sin usar) SIN gastarla todavía.
 * Devuelve al dueño que aprobó, igual que verificarPin; la operación la gasta con confirmarUso dentro de su
 * transacción, para que si falla (sin efectivo, sin existencias…) la aprobación siga sirviendo.
 */
async function consumir({ solicitud, permiso, sucursal, solicitante, operacion }) {
  if (!mongoose.isValidObjectId(solicitud)) throw solicitudInvalida('Solicitud de autorización inválida');
  if (!solicitante || !operacion?.tipo) throw new Error('consumir: falta el solicitante o la operación');
  const uso = { solicitud, permiso, sucursal, solicitante, operacion };
  const s = await SolicitudAutorizacion.findOne(filtroUso(uso)).select('resueltaPor resueltaPorNombre').lean();
  if (!s) throw await errorDeUso(solicitud);
  return { id: s.resueltaPor, nombre: s.resueltaPorNombre, rol: 'dueno', solicitud: s._id, remota: true, uso };
}

// Gasta las aprobaciones a distancia (cada permiso una sola vez). Llamar DENTRO de la transacción de la operación.
async function confirmarUso(autorizadores, session) {
  for (const a of [].concat(autorizadores)) {
    if (!a?.remota) continue;
    const s = await SolicitudAutorizacion.findOneAndUpdate(filtroUso(a.uso), { $set: { estado: 'usada', usadaEn: new Date() }, $push: { consumidos: a.uso.permiso } }, { new: true, session }).lean();
    if (!s) throw await errorDeUso(a.uso.solicitud);
  }
}

module.exports = { crear, obtener, pendientes, historial, ESTADOS_HISTORIAL, aprobar, rechazar, retirar, consumir, confirmarUso, huellaDe, TIPOS, MINUTOS_PARA_RESPONDER, MINUTOS_PARA_USAR };
