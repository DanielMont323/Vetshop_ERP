// Envío a domicilio: la venta se marca con la persona de ventas en línea, que cobra comisión sobre el total sin IVA.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Producto = require('../models/Producto');
const inv = require('../services/inventario');
const precios = require('../services/precios');
const { conTransaccion } = require('../helpers/transaccion');

let A, dueno, cajero, enLinea, otroCajero, collar;
const PRECIO = 11600; // $116.00 con IVA → base $100.00

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'A' });
  dueno = await h.sesion({ rol: 'dueno', pin: '4821' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  otroCajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  enLinea = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  collar = await Producto.create({ sku: 'COL', nombre: 'Collar', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: collar._id, precio: PRECIO }, dueno.usuario);
  await conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: collar._id, cantidad: 100, costoUnitario: 5000, origen: 'compra', usuario: dueno.usuario._id }, s));
  await h.abrirTurno(cajero, A);
});
afterAll(h.cerrar);

const api = (s, metodo, ruta, suc = A) => { const r = h.request(h.app)[metodo](ruta).set(h.auth(s.token, suc)); return r; };
const vender = (cantidad, extra = {}) => api(cajero, 'post', '/api/ventas').send({ claveOperacion: randomUUID(), partidas: [{ producto: String(collar._id), cantidad }], pagos: [{ metodo: 'efectivo', monto: PRECIO * cantidad }], ...extra });

test('el dueño marca quién atiende ventas en línea y fija la comisión', async () => {
  const r = await api(dueno, 'patch', `/api/usuarios/${enLinea.usuario._id}`, null).send({ ventasEnLinea: true });
  expect(r.status).toBe(200);
  expect(r.body.datos.ventasEnLinea).toBe(true);
  expect((await api(cajero, 'put', '/api/configuracion', null).send({ comisiones: { envioDomicilio: 500 } })).status).toBe(403);
  expect((await api(dueno, 'put', '/api/configuracion', null).send({ comisiones: { envioDomicilio: 6000 } })).status).toBe(400);
  const c = await api(dueno, 'put', '/api/configuracion', null).send({ comisiones: { envioDomicilio: 500 } });
  expect(c.body.datos.comisiones).toEqual({ envioDomicilio: 500 });
  const lista = await api(cajero, 'get', '/api/ventas/en-linea');
  expect(lista.body.datos).toEqual([{ id: String(enLinea.usuario._id), nombre: enLinea.usuario.nombre }]);
});

test('venta con envío: guarda quién la atendió, dirección y comisión (5 % de la base sin IVA)', async () => {
  const r = await vender(2, { envio: { vendedor: String(enLinea.usuario._id), direccion: 'Calle 1, Centro' } });
  expect([r.status, r.body.mensaje]).toEqual([201, undefined]);
  expect(r.body.datos.envio).toEqual({ vendedor: { id: String(enLinea.usuario._id), nombre: enLinea.usuario.nombre }, direccion: 'Calle 1, Centro', porcentaje: 500, comision: 1000 });
  const normal = await vender(1);
  expect([normal.status, normal.body.mensaje, normal.body.datos?.envio]).toEqual([201, undefined, null]);
});

test('solo personas marcadas de ventas en línea; sin vendedor → 400', async () => {
  expect((await vender(1, { envio: { vendedor: String(otroCajero.usuario._id) } })).status).toBe(400);
  expect((await vender(1, { envio: {} })).status).toBe(400);
});

test('reporte: comisiones por persona; la venta cancelada no cuenta; cambiar el % no cambia lo ya cobrado', async () => {
  await api(dueno, 'put', '/api/configuracion', null).send({ comisiones: { envioDomicilio: 1000 } });
  const otra = (await vender(1, { envio: { vendedor: String(enLinea.usuario._id) } })).body.datos;
  expect(otra.envio.comision).toBe(1000); // 10 % de $100
  const cancelada = (await vender(1, { envio: { vendedor: String(enLinea.usuario._id) } })).body.datos;
  await api(cajero, 'post', `/api/ventas/${cancelada.id}/cancelar`).send({ motivo: 'Prueba', autorizacion: { usuario: dueno.usuario.usuario, pin: '4821' } });
  const rep = (await api(dueno, 'get', '/api/reportes/ventas')).body.datos;
  expect(rep.envios).toEqual([{ vendedor: { id: String(enLinea.usuario._id), nombre: enLinea.usuario.nombre }, ventas: 2, total: PRECIO * 3, base: 30000, comision: 2000 }]);
});
