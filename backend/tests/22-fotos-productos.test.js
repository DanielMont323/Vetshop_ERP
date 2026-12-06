// Fotos de productos: el dueño sube (JPG/PNG, máx. 2 MB) o quita; la foto se sirve sin sesión para <img>,
// con URL versionada y caché larga. Los demás roles no pueden cambiarla.
const path = require('path');
const os = require('os');
const fs = require('fs');

const CARPETA = fs.mkdtempSync(path.join(os.tmpdir(), 'vetshop-fotos-'));
process.env.ALMACENAMIENTO = 'local';
process.env.ALMACENAMIENTO_CARPETA = CARPETA;

const h = require('./helpers/app');
const Producto = require('../models/Producto');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40, 2)]);

let dueno, cajero, producto;

beforeAll(async () => {
  await h.resetDb();
  const S = await h.crearSucursal();
  dueno = await h.sesion({ rol: 'dueno' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [S._id] });
  producto = await Producto.create({ sku: 'COL-1', nombre: 'Collar rojo', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_16' });
});
afterAll(async () => {
  await h.cerrar();
  fs.rmSync(CARPETA, { recursive: true, force: true });
});

const subir = (s, cuerpo, tipo) => h.request(h.app).put(`/api/productos/${producto._id}/foto`).set(h.auth(s.token)).set('Content-Type', tipo).send(cuerpo);
const foto = url => h.request(h.app).get(`/api${url}`);

test('sin foto: foto null y la ruta pública da 404', async () => {
  const r = await h.request(h.app).get(`/api/productos/${producto._id}`).set(h.auth(dueno.token));
  expect(r.body.datos.foto).toBeNull();
  expect((await foto(`/fotos-productos/${producto._id}`)).status).toBe(404);
  expect((await foto('/fotos-productos/no-es-id')).status).toBe(404);
});

let url1;
test('el dueño sube PNG; se sirve sin sesión, con caché larga y para otro dominio', async () => {
  const r = await subir(dueno, PNG, 'image/png');
  expect(r.status).toBe(200);
  url1 = r.body.datos.foto;
  expect(url1).toMatch(new RegExp(String.raw`^/fotos-productos/${producto._id}\?v=\d+$`));
  const img = await foto(url1);
  expect(img.status).toBe(200);
  expect(img.headers['content-type']).toBe('image/png');
  expect(img.headers['cache-control']).toMatch(/max-age=31536000/);
  expect(img.headers['cross-origin-resource-policy']).toBe('cross-origin');
  expect(Buffer.compare(img.body, PNG)).toBe(0);
  // Aparece también en la búsqueda (caja)
  const b = await h.request(h.app).get('/api/productos?q=collar').set(h.auth(cajero.token));
  expect(b.body.datos[0].foto).toBe(url1);
});

test('reemplazar cambia la URL (versión) y sirve la nueva', async () => {
  await new Promise(r => setTimeout(r, 5));
  const r = await subir(dueno, JPG, 'image/jpeg');
  expect(r.body.datos.foto).not.toBe(url1);
  const img = await foto(r.body.datos.foto);
  expect(img.headers['content-type']).toBe('image/jpeg');
});

test('validaciones: tipo, contenido falso, PDF y tamaño', async () => {
  expect((await subir(dueno, Buffer.from('%PDF-1.4 hola'), 'application/pdf')).status).toBe(400);
  expect((await subir(dueno, Buffer.from('no es imagen'), 'image/png')).status).toBe(400);
  expect((await subir(dueno, Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), 'image/png')).status).toBe(413);
});

test('cajero no puede subir ni quitar', async () => {
  expect((await subir(cajero, PNG, 'image/png')).status).toBe(403);
  expect((await h.request(h.app).delete(`/api/productos/${producto._id}/foto`).set(h.auth(cajero.token))).status).toBe(403);
});

test('quitar la foto', async () => {
  const r = await h.request(h.app).delete(`/api/productos/${producto._id}/foto`).set(h.auth(dueno.token));
  expect(r.status).toBe(200);
  expect(r.body.datos.foto).toBeNull();
  expect((await foto(`/fotos-productos/${producto._id}`)).status).toBe(404);
  const { Auditoria } = h.modelos;
  expect(await Auditoria.countDocuments({ entidadId: producto._id, accion: { $in: ['producto.foto', 'producto.quitar_foto'] } })).toBe(3);
});
