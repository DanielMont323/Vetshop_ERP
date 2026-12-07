// Clientes (globales). Consultar: catalogo:ver. Crear y modificar (incluidos lista de precios y crédito): dueño.
const Cliente = require('../models/Cliente');
const { soloClientesDeMostrador, esClienteDeMostrador } = require('../config/permisos');
const { conTransaccion } = require('../helpers/transaccion');
const { noEncontrado, solicitudInvalida } = require('../helpers/errores');
const { normalizar } = require('../helpers/texto');
const auditoria = require('./auditoria');

const CAMPOS = ['nombre', 'tipo', 'listaPrecios', 'rfc', 'telefono', 'email', 'whatsapp', 'direccion', 'notas', 'cumpleanos', 'activo'];
// Lo que puede capturar la caja (clientes:registrar): solo contacto, nunca crédito ni lista de precios
const CAMPOS_CONTACTO = ['telefono', 'whatsapp', 'email', 'direccion', 'notas', 'cumpleanos'];
const CAMPOS_CREDITO = ['activo', 'limite', 'dias', 'bonificacionProntoPago', 'diasProntoPago'];
const CAMPOS_FISCAL = ['razonSocial', 'regimen', 'codigoPostal', 'usoCfdi'];
const NOMBRE_PUBLICO_GENERAL = 'Público en general';

const publico = c => ({
  id: c._id,
  nombre: c.nombre,
  tipo: c.tipo,
  listaPrecios: c.listaPrecios,
  rfc: c.rfc || null,
  telefono: c.telefono || '',
  email: c.email || '',
  whatsapp: c.whatsapp || '',
  direccion: c.direccion || '',
  notas: c.notas || '',
  cumpleanos: c.cumpleanos || '',
  esPublicoGeneral: Boolean(c.esPublicoGeneral),
  lealtad: { puntos: c.lealtad?.puntos || 0, costales: c.lealtad?.costales || 0 },
  credito: {
    activo: Boolean(c.credito?.activo),
    limite: c.credito?.limite || 0,
    dias: c.credito?.dias ?? 30,
    bonificacionProntoPago: c.credito?.bonificacionProntoPago || 0,
    diasProntoPago: c.credito?.diasProntoPago ?? 8
  },
  fiscal: {
    razonSocial: c.fiscal?.razonSocial || '',
    regimen: c.fiscal?.regimen || '',
    codigoPostal: c.fiscal?.codigoPostal || '',
    usoCfdi: c.fiscal?.usoCfdi || 'G03'
  },
  activo: c.activo
});

// El cliente "Público en general" (lista público). Se crea la primera vez que se necesita.
async function publicoGeneral(session) {
  await Cliente.updateOne(
    { esPublicoGeneral: true },
    { $setOnInsert: { nombre: NOMBRE_PUBLICO_GENERAL, tipo: 'publico', listaPrecios: 'publico', esPublicoGeneral: true, activo: true } },
    { upsert: true, session }
  ).catch(error => {
    if (error.code !== 11000) throw error; // otra petición lo creó al mismo tiempo
  });
  return Cliente.findOne({ esPublicoGeneral: true }).session(session || null).lean();
}

const TIPOS_NEGOCIO = ['clinica', 'veterinaria', 'petshop', 'estetica'];

/**
 * Búsqueda de clientes con filtros y páginas.
 *   q: nombre, RFC, teléfono, WhatsApp, dirección o notas (sin acentos ni mayúsculas)
 *   tipo: 'publico' | 'negocio' (clínicas, veterinarias, petshops, estéticas) | un tipo exacto
 *   lealtad: solo los que llevan costales o puntos;  conRfc: solo los que tienen RFC (para facturar)
 *   sinGeneral: sin «Público en general» (directorio)
 * Devuelve { datos, total, pagina, limite }. «Público en general» va primero (salvo con tipo negocio o lealtad).
 */
// soloMostrador: cajero sin «vendedor autorizado» (ve solo clientes tipo público sin crédito)
async function listar({ q, activo, tipo, lealtad, conRfc, sinGeneral, pagina = 1, limite = 100 } = {}, { soloMostrador = false } = {}) {
  await publicoGeneral();
  const filtro = activo === undefined ? {} : { activo };
  if (tipo === 'negocio') filtro.tipo = { $in: TIPOS_NEGOCIO };
  else if (tipo) filtro.tipo = tipo;
  if (lealtad) filtro.$or = [{ 'lealtad.costales': { $gt: 0 } }, { 'lealtad.puntos': { $gt: 0 } }];
  if (conRfc) filtro.rfc = { $type: 'string' };
  if (sinGeneral) filtro.esPublicoGeneral = { $ne: true };
  if (soloMostrador) Object.assign(filtro, { tipo: 'publico', 'credito.activo': { $ne: true } });
  const lista = await Cliente.find(filtro).collation({ locale: 'es', strength: 1 }).sort({ esPublicoGeneral: -1, nombre: 1 }).lean();
  const texto = normalizar(q || '');
  const buscable = c => normalizar([c.nombre, c.rfc, c.telefono, c.whatsapp, c.direccion, c.notas].filter(Boolean).join(' '));
  const filtrados = texto ? lista.filter(c => buscable(c).includes(texto)) : lista;
  const inicio = (pagina - 1) * limite;
  return { datos: filtrados.slice(inicio, inicio + limite).map(publico), total: filtrados.length, pagina, limite };
}

async function obtener(id, { soloMostrador = false } = {}) {
  const c = await Cliente.findById(id).lean();
  if (!c || (soloMostrador && !esClienteDeMostrador(c))) throw noEncontrado('Cliente no encontrado');
  return publico(c);
}

const soloFiscal = (fiscal = {}) => Object.fromEntries(CAMPOS_FISCAL.filter(k => fiscal[k] !== undefined).map(k => [k, fiscal[k] === '' ? undefined : fiscal[k]]));
const soloCredito = (credito = {}) => Object.fromEntries(CAMPOS_CREDITO.filter(k => credito[k] !== undefined).map(k => [k, credito[k]]));

async function crear(datos, actor) {
  return conTransaccion(async session => {
    const [c] = await Cliente.create([{ ...datos, credito: soloCredito(datos.credito), fiscal: soloFiscal(datos.fiscal), esPublicoGeneral: false }], { session });
    await auditoria.registrar({ usuario: actor._id, accion: 'cliente.crear', entidad: 'Cliente', entidadId: c._id, despues: publico(c) }, session);
    return publico(c);
  });
}

async function actualizar(id, cambios, actor) {
  return conTransaccion(async session => {
    const c = await Cliente.findById(id).session(session);
    if (!c) throw noEncontrado('Cliente no encontrado');
    if (c.esPublicoGeneral && (cambios.activo === false || (cambios.listaPrecios && cambios.listaPrecios !== 'publico'))) {
      throw solicitudInvalida('"Público en general" siempre está activo y usa la lista de público');
    }
    const antes = publico(c);
    for (const campo of CAMPOS) if (cambios[campo] !== undefined) c[campo] = cambios[campo];
    for (const [campo, valor] of Object.entries(soloCredito(cambios.credito))) c.set(`credito.${campo}`, valor);
    for (const [campo, valor] of Object.entries(soloFiscal(cambios.fiscal))) c.set(`fiscal.${campo}`, valor);
    if (c.isModified()) {
      await c.save({ session });
      await auditoria.registrar({ usuario: actor._id, accion: 'cliente.actualizar', entidad: 'Cliente', entidadId: c._id, antes, despues: publico(c) }, session);
    }
    return publico(c);
  });
}

// Alta rápida desde la caja: cliente de público con lista de público; el dueño decide después crédito y lista
async function registrarRapido(datos, actor) {
  return crear({ nombre: datos.nombre, tipo: 'publico', listaPrecios: 'publico', ...Object.fromEntries(CAMPOS_CONTACTO.filter(k => datos[k] !== undefined).map(k => [k, datos[k]])) }, actor);
}

// Datos de contacto (la caja los mantiene al día)
async function actualizarContacto(id, cambios, actor) {
  return conTransaccion(async session => {
    const c = await Cliente.findById(id).session(session);
    if (!c) throw noEncontrado('Cliente no encontrado');
    if (c.esPublicoGeneral) throw solicitudInvalida('«Público en general» no tiene datos de contacto');
    if (soloClientesDeMostrador(actor) && !esClienteDeMostrador(c)) throw noEncontrado('Cliente no encontrado');
    const antes = publico(c);
    for (const campo of CAMPOS_CONTACTO) if (cambios[campo] !== undefined) c[campo] = cambios[campo] === '' ? undefined : cambios[campo];
    if (c.isModified()) {
      await c.save({ session });
      await auditoria.registrar({ usuario: actor._id, accion: 'cliente.contacto', entidad: 'Cliente', entidadId: c._id, antes, despues: publico(c) }, session);
    }
    return publico(c);
  });
}

module.exports = { registrarRapido, actualizarContacto, listar, obtener, crear, actualizar, publicoGeneral, NOMBRE_PUBLICO_GENERAL };
