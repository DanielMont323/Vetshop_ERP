// Observación de Carlos: los cajeros normales solo venden a «Público en general» (y clientes de mostrador);
// clínicas, veterinarias, crédito y cobranza solo los vendedores autorizados. Lo revisa el servidor.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Producto = require('../models/Producto');
const Cliente = require('../models/Cliente');
const inv = require('../services/inventario');
const precios = require('../services/precios');
const { conTransaccion } = require('../helpers/transaccion');

let A, dueno, normal, autorizado, collar, clinica, mostrador;

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'A' });
  dueno = await h.sesion({ rol: 'dueno', pin: '4821' });
  normal = await h.sesion({ rol: 'cajero', sucursales: [A._id], vendedorAutorizado: false });
  autorizado = await h.sesion({ rol: 'cajero', sucursales: [A._id], vendedorAutorizado: true });
  collar = await Producto.create({ sku: 'COL', nombre: 'Collar', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: collar._id, precio: 14900 }, dueno.usuario);
  await precios.fijarPrecio({ clave: 'clinica', productoId: collar._id, precio: 12000 }, dueno.usuario);
  await conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: collar._id, cantidad: 50, costoUnitario: 7000, lote: 'C1', origen: 'compra', usuario: dueno.usuario._id }, s));
  clinica = await Cliente.create({ nombre: 'Clínica Patitas', tipo: 'clinica', listaPrecios: 'clinica', credito: { activo: true, limite: 1000000, dias: 30 } });
  mostrador = await Cliente.create({ nombre: 'Ana (factura)', tipo: 'publico', listaPrecios: 'publico', rfc: 'XAXX010101000' });
  await h.abrirTurno(normal, A, { caja: 1 });
  await h.abrirTurno(autorizado, A, { caja: 2 });
});
afterAll(h.cerrar);

const api = () => h.request(h.app);
const vender = (s, cliente, pagos = [{ metodo: 'efectivo', monto: 14900 }]) =>
  api().post('/api/ventas').set(h.auth(s.token, A)).send({ claveOperacion: randomUUID(), ...(cliente && { cliente: String(cliente._id) }), partidas: [{ producto: String(collar._id), cantidad: 1 }], pagos });

test('el perfil del cajero normal no trae clientes registrados, crédito ni abonos', async () => {
  const p = (await api().get('/api/auth/me').set(h.auth(normal.token))).body.datos.permisos;
  expect(p).toContain('ventas:cobrar');
  expect(p).not.toContain('ventas:clientes_registrados');
  expect(p).not.toContain('credito:vender');
  expect(p).not.toContain('cobranza:registrar_abono');
  expect((await api().get('/api/auth/me').set(h.auth(autorizado.token))).body.datos.permisos).toContain('ventas:clientes_registrados');
});

test('cajero normal: vende a público en general y a clientes de mostrador; no a la clínica', async () => {
  expect((await vender(normal)).status).toBe(201);
  expect((await vender(normal, mostrador)).status).toBe(201);
  const r = await vender(normal, clinica, [{ metodo: 'efectivo', monto: 12000 }]);
  expect(r.status).toBe(403);
  expect(r.body.codigo).toBe('VENDEDOR_NO_AUTORIZADO');
  const espera = await api().post('/api/ventas/espera').set(h.auth(normal.token, A)).send({ cliente: String(clinica._id), partidas: [{ producto: String(collar._id), cantidad: 1 }] });
  expect(espera.status).toBe(403);
});

test('cajero normal: la lista y la ficha de clientes solo muestran los de mostrador; tampoco ve cobranza', async () => {
  const lista = (await api().get('/api/clientes').set(h.auth(normal.token, A))).body.datos.map(c => c.nombre);
  expect(lista).toContain('Ana (factura)');
  expect(lista).not.toContain('Clínica Patitas');
  expect((await api().get(`/api/clientes/${clinica._id}`).set(h.auth(normal.token, A))).status).toBe(404);
  expect((await api().get(`/api/cobranza/clientes/${clinica._id}`).set(h.auth(normal.token, A))).status).toBe(403);
  expect((await api().patch(`/api/clientes/${clinica._id}/contacto`).set(h.auth(normal.token, A)).send({ telefono: '3110000000' })).status).toBe(404);
});

test('vendedor autorizado: vende a la clínica a crédito y ve todos los clientes', async () => {
  const r = await vender(autorizado, clinica, [{ metodo: 'credito', monto: 12000 }]);
  expect(r.status).toBe(201);
  const lista = (await api().get('/api/clientes').set(h.auth(autorizado.token, A))).body.datos.map(c => c.nombre);
  expect(lista).toContain('Clínica Patitas');
});

test('el dueño marca o quita «vendedor autorizado» y aplica de inmediato', async () => {
  const marcar = v => api().patch(`/api/usuarios/${normal.usuario._id}`).set(h.auth(dueno.token)).send({ vendedorAutorizado: v });
  const r = await marcar(true);
  expect(r.status).toBe(200);
  expect(r.body.datos.vendedorAutorizado).toBe(true);
  expect((await vender(normal, clinica, [{ metodo: 'efectivo', monto: 12000 }])).status).toBe(201);
  await marcar(false);
  expect((await vender(normal, clinica, [{ metodo: 'efectivo', monto: 12000 }])).status).toBe(403);
  expect((await api().patch(`/api/usuarios/${normal.usuario._id}`).set(h.auth(dueno.token)).send({ vendedorAutorizado: 'si' })).status).toBe(400);
});
