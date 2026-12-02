// Búsqueda de clientes con muchos registros: páginas con total, filtros por tipo, lealtad y RFC, y búsqueda en notas.
const h = require('./helpers/app');
const Cliente = require('../models/Cliente');

let cajero;
beforeAll(async () => {
  await h.resetDb();
  cajero = await h.sesion({ rol: 'cajero', sucursales: [(await h.crearSucursal({ nombre: 'A' }))._id] });
  const docs = Array.from({ length: 250 }, (_, i) => ({
    nombre: `Cliente ${String(i + 1).padStart(3, '0')} (prueba)`, tipo: 'publico', listaPrecios: 'publico',
    notas: i === 7 ? 'Carga inicial de lealtad (sucursal Juárez, tarjeta 900)' : undefined,
    lealtad: { puntos: 0, costales: i % 10 === 0 ? 3 : 0 }
  }));
  docs.push({ nombre: 'Clínica Patitas (prueba)', tipo: 'clinica', listaPrecios: 'clinica', rfc: 'CPA850101AB1' });
  await Cliente.insertMany(docs);
});
afterAll(h.cerrar);

const listar = query => h.request(h.app).get('/api/clientes').query(query).set(h.auth(cajero.token)).then(r => r.body);

test('páginas con total; ya no se corta en 100 sin avisar', async () => {
  const p1 = await listar({ activo: true });
  expect(p1).toMatchObject({ total: 252, pagina: 1, limite: 100 });
  expect(p1.datos).toHaveLength(100);
  expect(p1.datos[0].esPublicoGeneral).toBe(true);
  const p3 = await listar({ activo: true, pagina: 3 });
  expect(p3.datos).toHaveLength(52);
  expect((await listar({ limite: 500 })).datos).toHaveLength(252);
  expect((await listar({ sinGeneral: true })).total).toBe(251);
});

test('filtros: negocio, lealtad, con RFC y búsqueda en notas', async () => {
  expect((await listar({ tipo: 'negocio' })).datos.map(c => c.nombre)).toEqual(['Clínica Patitas (prueba)']);
  expect((await listar({ lealtad: true })).total).toBe(25);
  expect((await listar({ conRfc: true })).datos.map(c => c.rfc)).toEqual(['CPA850101AB1']);
  expect((await listar({ q: 'tarjeta 900' })).datos.map(c => c.nombre)).toEqual(['Cliente 008 (prueba)']);
  expect((await listar({ q: 'cliente 2' })).total).toBe(51); // 200–250 y 002, 012…: sin acentos ni mayúsculas
});
