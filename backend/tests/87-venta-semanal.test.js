// Venta por semana: cantidades por semana (lunes a domingo, Tepic), promedio, alcance, sugerido y comparativo entre tiendas.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Producto = require('../models/Producto');
const Venta = require('../models/Venta');
const precios = require('../services/precios');
const inv = require('../services/inventario');
const { conTransaccion } = require('../helpers/transaccion');
const { diaLocal } = require('../helpers/fechas');
const { inicioSemana } = require('../services/ventaSemanal');

const HORA = 3600000;
const SEMANA = 7 * 24 * HORA;
let A, B, dueno, cajeroA, cajeroB, croqueta;
const api = (s, ruta, sucursal) => h.request(h.app).get(ruta).set(h.auth(s.token, sucursal));

async function vender(s, sucursal, cantidad, fecha) {
  const res = await h.request(h.app).post('/api/ventas').set(h.auth(s.token, sucursal)).send({
    claveOperacion: randomUUID(), partidas: [{ producto: String(croqueta._id), cantidad }], pagos: [{ metodo: 'efectivo', monto: cantidad * 10000 }]
  });
  if (res.status !== 201) throw new Error(JSON.stringify(res.body));
  await Venta.collection.updateOne({ _id: new Venta.base.Types.ObjectId(String(res.body.datos.id)) }, { $set: { fecha } }); // salta la regla de inmutabilidad (solo en pruebas)
}

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  B = await h.crearSucursal({ nombre: 'Norte' });
  dueno = await h.sesion({ rol: 'dueno' });
  cajeroA = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [B._id] });
  croqueta = await Producto.create({ sku: 'CRO', nombre: 'Croqueta 2kg', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: croqueta._id, precio: 10000 }, dueno.usuario);
  for (const s of [A, B]) {
    await conTransaccion(t => inv.registrarEntrada({ sucursal: s._id, producto: croqueta._id, cantidad: 20, costoUnitario: 6000, origen: 'compra', usuario: dueno.usuario._id }, t));
  }
  await h.abrirTurno(cajeroA, A);
  await h.abrirTurno(cajeroB, B);
  const inicio = inicioSemana();
  await vender(cajeroA, A, 2, new Date()); // semana en curso
  await vender(cajeroA, A, 2, new Date(inicio.getTime() - HORA)); // semana pasada
  await vender(cajeroA, A, 2, new Date(inicio.getTime() - 2 * SEMANA - HORA)); // hace 3 semanas
  await vender(cajeroA, A, 2, new Date(inicio.getTime() - 2 * SEMANA - 2 * HORA));
  await vender(cajeroB, B, 1, new Date(inicio.getTime() - HORA));
});
afterAll(() => h.cerrar());

test('la semana empieza el lunes a las 0:00 de Tepic', () => {
  const inicio = inicioSemana();
  const [a, m, d] = diaLocal(inicio).split('-').map(Number);
  expect(new Date(Date.UTC(a, m - 1, d)).getUTCDay()).toBe(1);
  expect(inicio.getTime()).toBeLessThanOrEqual(Date.now());
  expect(Date.now() - inicio.getTime()).toBeLessThan(SEMANA);
});

describe('por sucursal', () => {
  test('cantidades por semana, promedio sin la semana en curso, existencia y alcance', async () => {
    const res = await api(dueno, '/api/compras/venta-semanal?semanas=4&cobertura=2', A);
    expect(res.status).toBe(200);
    expect(res.body.semanas).toHaveLength(4);
    const f = res.body.datos.find(x => x.producto.sku === 'CRO');
    expect(f).toMatchObject({ porSemana: [0, 4, 0, 2], estaSemana: 2, total: 6, promedio: 1.5, existencia: 12, semanasAlcance: 8, sugerido: 0 });
  });

  test('el mínimo de la sucursal sube lo sugerido', async () => {
    await Producto.updateOne({ _id: croqueta._id }, { $set: { minimos: [{ sucursal: A._id, cantidad: 15 }] } });
    const f = (await api(dueno, '/api/compras/venta-semanal?semanas=4&cobertura=2', A)).body.datos.find(x => x.producto.sku === 'CRO');
    expect(f.sugerido).toBe(3);
    const soloPorPedir = await api(dueno, '/api/compras/venta-semanal?semanas=4&todos=false', A);
    expect(soloPorPedir.body.totales.porPedir).toBe(1);
  });

  test('pide sucursal y valida los parámetros; el cajero no tiene acceso', async () => {
    expect((await api(dueno, '/api/compras/venta-semanal')).status).toBe(400);
    expect((await api(dueno, '/api/compras/venta-semanal?semanas=5', A)).status).toBe(400);
    expect((await api(cajeroA, '/api/compras/venta-semanal', A)).status).toBe(403);
  });
});

describe('comparar tiendas', () => {
  test('promedio semanal y existencia de cada tienda', async () => {
    const res = await api(dueno, '/api/compras/venta-semanal/comparar?semanas=4');
    expect(res.status).toBe(200);
    expect(res.body.tiendas.map(t => t.nombre)).toEqual(['Centro', 'Norte']);
    const f = res.body.datos.find(x => x.producto.sku === 'CRO');
    expect(f.porTienda).toEqual([{ promedio: 1.5, estaSemana: 2, existencia: 12 }, { promedio: 0.25, estaSemana: 0, existencia: 19 }]);
    expect(f.promedioTotal).toBe(1.75);
  });
});
