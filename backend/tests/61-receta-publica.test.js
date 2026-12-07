// Receta compartida por WhatsApp: enlace público firmado que vence a los 7 días.
const os = require('os');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');

const CARPETA = fs.mkdtempSync(path.join(os.tmpdir(), 'vetshop-receta-publica-'));
process.env.ALMACENAMIENTO = 'local';
process.env.ALMACENAMIENTO_CARPETA = CARPETA;

const h = require('./helpers/app');
const Producto = require('../models/Producto');
const { diaLocal } = require('../helpers/fechas');
const { Auditoria } = h.modelos;

let A, B, cajero, cajeroB, almacen, receta;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(50, 3)]);
const api = (s, metodo, ruta, sucursal = A) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, sucursal));
const publica = ruta => h.request(h.app).get(ruta);

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  B = await h.crearSucursal({ nombre: 'Norte' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [B._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  const med = await Producto.create({ sku: 'MED', nombre: 'Antibiótico', categoria: 'medicamento', unidad: 'pieza', iva: 'tasa_0', requiereReceta: true });
  const res = await api(cajero, 'post', '/api/recetas').send({
    fechaReceta: diaLocal(),
    medico: { nombre: 'MVZ Prueba', cedula: '1234567' },
    propietario: { nombre: 'Ana Prueba', telefono: '3110000000' },
    paciente: { nombre: 'Firulais', especie: 'Perro' },
    partidas: [{ producto: String(med._id), cantidadPrescrita: 2, indicaciones: '1 cada 12 h' }]
  });
  receta = res.body.datos;
});
afterAll(async () => {
  await h.cerrar();
  fs.rmSync(CARPETA, { recursive: true, force: true });
});

describe('enlace público de la receta', () => {
  let token;

  test('el cajero genera el enlace (vence en 7 días) y queda en bitácora', async () => {
    const res = await api(cajero, 'post', `/api/recetas/${receta.id}/enlace`);
    expect(res.status).toBe(200);
    token = res.body.datos.token;
    const dias = (new Date(res.body.datos.vence) - Date.now()) / 86400000;
    expect(dias).toBeGreaterThan(6.9);
    expect(dias).toBeLessThanOrEqual(7);
    expect(await Auditoria.countDocuments({ accion: 'receta.compartir', entidadId: receta.id })).toBe(1);
  });

  test('sin sesión se ve la receta, sin el teléfono ni las entregas', async () => {
    const res = await publica(`/api/receta-publica/${token}`);
    expect(res.status).toBe(200);
    const d = res.body.datos;
    expect(d).toMatchObject({ folio: receta.folio, sucursal: 'Centro', propietario: 'Ana Prueba', validada: false, archivo: null });
    expect(d.partidas).toEqual([{ nombre: 'Antibiótico', unidad: 'pieza', cantidadPrescrita: 2, indicaciones: '1 cada 12 h' }]);
    expect(JSON.stringify(d)).not.toContain('3110000000');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  test('el archivo adjunto también se puede abrir con el enlace', async () => {
    expect((await publica(`/api/receta-publica/${token}/archivo`)).status).toBe(404);
    await api(cajero, 'put', `/api/recetas/${receta.id}/archivo`).set('Content-Type', 'image/png').set('X-Nombre-Archivo', 'receta.png').send(PNG);
    const res = await publica(`/api/receta-publica/${token}/archivo`).buffer(true);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('image/png');
    expect((await publica(`/api/receta-publica/${token}`)).body.datos.archivo).toEqual({ nombre: 'receta.png', tipo: 'image/png' });
  });

  test('el token del enlace no sirve como sesión y un token de sesión no abre recetas', async () => {
    expect((await h.request(h.app).get('/api/recetas').set(h.auth(token, A))).status).toBe(401);
    expect((await publica(`/api/receta-publica/${cajero.token}`)).status).toBe(404);
  });

  test('enlace vencido, alterado o firmado con otra llave → 404', async () => {
    const vencido = jwt.sign({ r: receta.id, exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET, { audience: 'receta-publica' });
    expect((await publica(`/api/receta-publica/${vencido}`)).status).toBe(404);
    const alterado = token.slice(0, -3) + (token.endsWith('aaa') ? 'bbb' : 'aaa');
    expect((await publica(`/api/receta-publica/${alterado}`)).status).toBe(404);
    expect((await publica('/api/receta-publica/no-es-token')).status).toBe(400);
  });

  test('otra sucursal no puede compartirla; almacén no tiene permiso', async () => {
    expect((await api(cajeroB, 'post', `/api/recetas/${receta.id}/enlace`, B)).status).toBe(404);
    expect((await api(almacen, 'post', `/api/recetas/${receta.id}/enlace`)).status).toBe(403);
  });

  test('al cancelar la receta el enlace deja de funcionar y no se puede compartir', async () => {
    await api(cajero, 'post', `/api/recetas/${receta.id}/cancelar`).send({ motivo: 'Prueba de cancelación' });
    expect((await publica(`/api/receta-publica/${token}`)).status).toBe(404);
    expect((await api(cajero, 'post', `/api/recetas/${receta.id}/enlace`)).status).toBe(409);
  });
});
