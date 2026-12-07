// Carnet digital: vacunas y desparasitaciones por mascota, recordatorio de la próxima dosis, enlace público.
const h = require('./helpers/app');
const Cliente = require('../models/Cliente');
const Mascota = require('../models/Mascota');
const Producto = require('../models/Producto');
const Recordatorio = require('../models/Recordatorio');
const { diaLocal } = require('../helpers/fechas');
const { sumarDias } = require('../services/recordatorios');
const { Auditoria } = h.modelos;

let A, B, cajero, cajeroB, medico, almacen, cliente, luna, vacuna;
const api = (s, metodo, ruta, sucursal = A) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, sucursal));
const hoy = diaLocal();

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  B = await h.crearSucursal({ nombre: 'Norte' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [B._id] });
  medico = await h.sesion({ rol: 'medico_responsable', sucursales: [A._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  cliente = await Cliente.create({ nombre: 'Ana Prueba', tipo: 'publico', listaPrecios: 'publico', whatsapp: '3110000000' });
  luna = await Mascota.create({ cliente: cliente._id, nombre: 'Luna', especie: 'perro', raza: 'Beagle', nacimiento: '2026-08-01' });
  vacuna = await Producto.create({ sku: 'VAC', nombre: 'Vacuna Puppy DP', categoria: 'biologico', unidad: 'pieza', iva: 'tasa_0' });
});
afterAll(() => h.cerrar());

const registrar = (s, extra = {}, sucursal = A) =>
  api(s, 'post', '/api/carnet', sucursal).send({ mascota: String(luna._id), tipo: 'vacuna', fecha: hoy, ...extra });

describe('carnet de la mascota', () => {
  let primera;

  test('la caja registra una vacuna con producto, lote, peso y próxima dosis → recordatorio', async () => {
    const res = await registrar(cajero, { producto: String(vacuna._id), lote: 'L-77', peso: 4500, proximaFecha: sumarDias(hoy, 21), aplicadoPor: 'MVZ Prueba' });
    expect(res.status).toBe(201);
    primera = res.body.datos;
    expect(primera).toMatchObject({ nombre: 'Vacuna Puppy DP', lote: 'L-77', peso: 4500, proximaFecha: sumarDias(hoy, 21) });
    const r = await Recordatorio.findById(primera.recordatorio).setOptions({ sinAlcance: true }).lean();
    expect(r).toMatchObject({ tipo: 'vacuna', fecha: sumarDias(hoy, 21), estado: 'pendiente', descripcion: 'Vacuna: Vacuna Puppy DP' });
    expect(String(r.sucursal)).toBe(String(A._id));
    expect(String(r.mascota)).toBe(String(luna._id));
    expect((await Mascota.findById(luna._id).lean()).peso).toBe(4500);
    expect(await Auditoria.countDocuments({ accion: 'carnet.registrar' })).toBe(1);
  });

  test('la siguiente dosis de lo mismo cierra el recordatorio anterior', async () => {
    const res = await registrar(medico, { producto: String(vacuna._id), proximaFecha: sumarDias(hoy, 365) });
    expect(res.status).toBe(201);
    expect((await Recordatorio.findById(primera.recordatorio).setOptions({ sinAlcance: true }).lean()).estado).toBe('hecho');
    expect((await Recordatorio.findById(res.body.datos.recordatorio).setOptions({ sinAlcance: true }).lean()).estado).toBe('pendiente');
  });

  test('desparasitación sin producto (nombre libre) y sin próxima dosis: no crea recordatorio', async () => {
    const res = await registrar(cajeroB, { tipo: 'desparasitacion', nombre: 'Desparasitante de otra clínica' }, B);
    expect(res.status).toBe(201);
    expect(res.body.datos.recordatorio).toBeNull();
  });

  test('validaciones: fecha futura, próxima antes de la aplicación, sin nombre, almacén sin permiso', async () => {
    expect((await registrar(cajero, { fecha: sumarDias(hoy, 1), nombre: 'X' })).status).toBe(400);
    expect((await registrar(cajero, { nombre: 'X', proximaFecha: hoy })).status).toBe(400);
    expect((await registrar(cajero, {})).status).toBe(400);
    expect((await registrar(cajero, { nombre: 'X', fecha: '2026-02-30' })).status).toBe(400);
    expect((await registrar(almacen, { nombre: 'X' })).status).toBe(403);
  });

  test('el carnet se ve desde cualquier sucursal, más reciente primero', async () => {
    const res = await api(cajeroB, 'get', `/api/carnet/mascota/${luna._id}`, B);
    expect(res.status).toBe(200);
    expect(res.body.datos.mascota.nombre).toBe('Luna');
    expect(res.body.datos.aplicaciones).toHaveLength(3);
  });

  test('anular conserva el registro tachado y cancela su recordatorio abierto', async () => {
    const lista = (await api(cajero, 'get', `/api/carnet/mascota/${luna._id}`)).body.datos.aplicaciones;
    const conRecordatorio = lista.find(a => a.recordatorio && a.proximaFecha === sumarDias(hoy, 365));
    const res = await api(cajero, 'post', `/api/carnet/${conRecordatorio.id}/anular`).send({ motivo: 'Capturada por error' });
    expect(res.body.datos.anulada).toBe(true);
    expect((await Recordatorio.findById(conRecordatorio.recordatorio).setOptions({ sinAlcance: true }).lean()).estado).toBe('cancelado');
    expect((await api(cajero, 'post', `/api/carnet/${conRecordatorio.id}/anular`).send({ motivo: 'otra vez' })).status).toBe(409);
  });
});

describe('enlace público del carnet', () => {
  let token;

  test('genera el enlace (30 días) y sin sesión muestra el carnet sin anuladas ni teléfono', async () => {
    const e = await api(cajero, 'post', `/api/carnet/mascota/${luna._id}/enlace`);
    expect(e.status).toBe(200);
    token = e.body.datos.token;
    expect((new Date(e.body.datos.vence) - Date.now()) / 86400000).toBeGreaterThan(29.9);
    const res = await h.request(h.app).get(`/api/carnet-publico/${token}`);
    expect(res.status).toBe(200);
    expect(res.body.datos.mascota).toMatchObject({ nombre: 'Luna', raza: 'Beagle', peso: 4500 });
    expect(res.body.datos.propietario).toBe('Ana Prueba');
    expect(res.body.datos.aplicaciones).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toContain('3110000000');
  });

  test('un enlace de receta o de sesión no abre el carnet', async () => {
    expect((await h.request(h.app).get(`/api/carnet-publico/${cajero.token}`)).status).toBe(404);
    expect((await h.request(h.app).get(`/api/receta-publica/${token}`)).status).toBe(404);
  });
});
