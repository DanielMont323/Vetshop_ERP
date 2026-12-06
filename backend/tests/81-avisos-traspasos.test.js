// Avisos de traspasos: al enviar les llega al cajero y almacén del destino y al dueño; al recibir, al dueño y al
// almacén de origen (quién, cuándo y si faltó algo). El cajero solo ve y recibe lo que llega a su sucursal.
const h = require('./helpers/app');
const Producto = require('../models/Producto');
const inv = require('../services/inventario');
const { conTransaccion } = require('../helpers/transaccion');

let ALM, TA, TB, dueno, almacen, cajeroA, cajeroB, med;

beforeAll(async () => {
  await h.resetDb();
  ALM = await h.crearSucursal({ nombre: 'Almacén', tipo: 'almacen' });
  TA = await h.crearSucursal({ nombre: 'Tienda A' });
  TB = await h.crearSucursal({ nombre: 'Tienda B' });
  dueno = await h.sesion({ rol: 'dueno', pin: '4821' });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [ALM._id], nombre: 'Ana Almacén' });
  cajeroA = await h.sesion({ rol: 'cajero', sucursales: [TA._id], nombre: 'Juan Caja' });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [TB._id] });
  med = await Producto.create({ sku: 'MED', nombre: 'Antibiótico', categoria: 'medicamento', unidad: 'pieza', iva: 'tasa_0' });
  await conTransaccion(s => inv.registrarEntrada({ sucursal: ALM._id, producto: med._id, cantidad: 20, costoUnitario: 1000, lote: 'L1', caducidad: '06/2028', origen: 'compra', usuario: dueno.usuario._id }, s));
});
afterAll(h.cerrar);

const api = (s, metodo, ruta, sucursal) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, sucursal));
const avisos = async s => (await api(s, 'get', '/api/avisos')).body;
const enviar = cantidad => api(almacen, 'post', '/api/traspasos', ALM).send({ destino: String(TA._id), partidas: [{ producto: String(med._id), cantidad }] });

let t1;

test('al enviar: avisa al cajero del destino y al dueño; no al que envía ni a otra tienda', async () => {
  const res = await enviar(5);
  expect(res.status).toBe(201);
  t1 = res.body.datos;
  const a = await avisos(cajeroA);
  expect(a.sinLeer).toBe(1);
  expect(a.datos[0]).toMatchObject({ tipo: 'traspaso.enviado', leido: false, enlace: `/traspasos?id=${t1.id}&en=${TA._id},${ALM._id}` });
  expect(a.datos[0].titulo).toMatch(/Mercancía en camino: T-1 de Almacén a Tienda A/);
  expect(a.datos[0].detalle).toEqual(expect.arrayContaining(['5 pz Antibiótico']));
  expect((await avisos(dueno)).sinLeer).toBe(1);
  expect((await avisos(almacen)).sinLeer).toBe(0);
  expect((await avisos(cajeroB)).sinLeer).toBe(0);
});

test('el cajero ve y abre solo los traspasos que llegan a su sucursal; no envía ni cancela', async () => {
  const lista = await api(cajeroA, 'get', '/api/traspasos', TA);
  expect(lista.status).toBe(200);
  expect(lista.body.datos.map(t => t.id)).toEqual([t1.id]);
  expect((await api(cajeroA, 'get', `/api/traspasos/${t1.id}`, TA)).status).toBe(200);
  expect((await api(cajeroB, 'get', `/api/traspasos/${t1.id}`, TB)).status).toBe(404);
  expect((await api(cajeroA, 'get', '/api/traspasos/destinos', TA)).status).toBe(403);
  expect((await api(cajeroA, 'post', `/api/traspasos/${t1.id}/cancelar`, TA).send({ motivo: 'no quiero' })).status).toBe(403);
});

test('el cajero recibe con faltante: avisa al dueño y al almacén de origen quién recibió y qué faltó', async () => {
  const res = await api(cajeroA, 'post', `/api/traspasos/${t1.id}/recibir`, TA).send({ recibidos: [[4]], observaciones: 'Una caja rota' });
  expect(res.status).toBe(200);
  expect(res.body.datos.estado).toBe('con_diferencia');
  const d = await avisos(dueno);
  expect(d.sinLeer).toBe(2);
  expect(d.datos[0].titulo).toBe('Recibido con diferencia: T-1 en Tienda A');
  expect(d.datos[0].detalle[0]).toMatch(/^Recibió Juan Caja el \d\d\/\d\d\/\d{4} \d\d:\d\d \(enviado desde Almacén\)$/);
  expect(d.datos[0].detalle).toEqual(expect.arrayContaining(['Faltó 1 pz Antibiótico (lote L1)', 'Nota: Una caja rota']));
  expect((await avisos(almacen)).datos[0].tipo).toBe('traspaso.con_diferencia');
  expect((await avisos(cajeroA)).sinLeer).toBe(1); // no se avisa a sí mismo
});

test('recibido completo y cancelado también avisan', async () => {
  const t2 = (await enviar(2)).body.datos;
  await api(cajeroA, 'post', `/api/traspasos/${t2.id}/recibir`, TA).send({ recibidos: [[2]] });
  expect((await avisos(dueno)).datos[0].titulo).toBe('Recibido completo: T-2 en Tienda A');
  const t3 = (await enviar(1)).body.datos;
  await api(almacen, 'post', `/api/traspasos/${t3.id}/cancelar`, ALM).send({ motivo: 'Error de captura' });
  const c = (await avisos(cajeroA)).datos[0];
  expect(c.tipo).toBe('traspaso.cancelado');
  expect(c.detalle[0]).toBe('Canceló Ana Almacén: Error de captura');
});

test('marcar leído uno y todos; no se marca un aviso ajeno', async () => {
  const { datos } = await avisos(cajeroA);
  expect((await api(cajeroB, 'post', `/api/avisos/${datos[0].id}/leido`)).status).toBe(404);
  expect((await api(cajeroA, 'post', `/api/avisos/${datos[0].id}/leido`)).status).toBe(200);
  expect((await avisos(cajeroA)).datos[0].leido).toBe(true);
  expect((await api(cajeroA, 'post', '/api/avisos/leidos')).status).toBe(200);
  expect((await avisos(cajeroA)).sinLeer).toBe(0);
});

test('sin sesión → 401', async () => {
  expect((await h.request(h.app).get('/api/avisos')).status).toBe(401);
});
