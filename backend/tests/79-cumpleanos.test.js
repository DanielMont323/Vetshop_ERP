// Cumpleaños de clientes y mascotas: captura del cumpleaños del cliente, listados hoy / semana / mes y mensajes editables.
const h = require('./helpers/app');
const { diaLocal } = require('../helpers/fechas');
const { diasDelRango, listar } = require('../services/cumpleanos');

let dueno, cajero, almacen, ana, beto;
const hoy = diaLocal();
const mmdd = hoy.slice(5);
const enDias = n => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

beforeAll(async () => {
  await h.resetDb();
  const A = await h.crearSucursal({ nombre: 'A' });
  dueno = await h.sesion({ rol: 'dueno', pin: '4821' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  const alta = datos => h.request(h.app).post('/api/clientes/rapido').set(h.auth(cajero.token)).send(datos);
  ana = (await alta({ nombre: 'Ana (prueba)', whatsapp: '3111234567', cumpleanos: `1990-${mmdd}` })).body.datos;
  beto = (await alta({ nombre: 'Beto (prueba)', cumpleanos: enDias(3).slice(5) })).body.datos;
});
afterAll(h.cerrar);

const api = (s, metodo, ruta) => h.request(h.app)[metodo](ruta).set(h.auth(s.token));

test('el cumpleaños del cliente se guarda con o sin año y se valida', async () => {
  expect(ana.cumpleanos).toBe(`1990-${mmdd}`);
  expect(beto.cumpleanos).toBe(enDias(3).slice(5));
  for (const malo of ['13-01', '02-30', '1990-02-30', 'mañana']) {
    expect((await api(cajero, 'patch', `/api/clientes/${ana.id}/contacto`).send({ cumpleanos: malo })).status).toBe(400);
  }
  expect((await api(cajero, 'patch', `/api/clientes/${beto.id}/contacto`).send({ cumpleanos: '02-29' })).body.datos.cumpleanos).toBe('02-29');
  expect((await api(cajero, 'patch', `/api/clientes/${beto.id}/contacto`).send({ cumpleanos: enDias(3).slice(5) })).status).toBe(200);
});

test('hoy, semana y mes: clientes y mascotas, con la edad que cumplen', async () => {
  await api(cajero, 'post', '/api/mascotas').send({ cliente: ana.id, nombre: 'Firulais', especie: 'perro', nacimiento: `2022-${mmdd}` });
  await api(cajero, 'post', '/api/mascotas').send({ cliente: beto.id, nombre: 'Michi', especie: 'gato', nacimiento: `2020-${enDias(5).slice(5)}` });
  await api(cajero, 'post', '/api/mascotas').send({ cliente: beto.id, nombre: 'Recién nacido', especie: 'gato', nacimiento: hoy }); // nació hoy: aún no cumple

  const deHoy = (await api(cajero, 'get', '/api/cumpleanos?rango=hoy')).body.datos;
  expect(deHoy.cumpleanos.map(c => [c.tipo, c.nombre, c.cumple])).toEqual([
    ['cliente', 'Ana (prueba)', Number(hoy.slice(0, 4)) - 1990],
    ['mascota', 'Firulais', Number(hoy.slice(0, 4)) - 2022]
  ]);
  expect(deHoy.cumpleanos[1].cliente).toMatchObject({ nombre: 'Ana (prueba)', whatsapp: '3111234567' });

  const semana = (await api(cajero, 'get', '/api/cumpleanos?rango=semana')).body.datos.cumpleanos;
  expect(semana.map(c => c.nombre)).toEqual(['Ana (prueba)', 'Firulais', 'Beto (prueba)', 'Michi']);
  expect(semana.find(c => c.nombre === 'Beto (prueba)')).toMatchObject({ fecha: enDias(3), cumple: null });

  const mes = (await api(dueno, 'get', '/api/cumpleanos?rango=mes')).body.datos.cumpleanos;
  expect(mes.every(c => c.fecha.slice(0, 7) === hoy.slice(0, 7))).toBe(true);
  expect(mes.some(c => c.nombre === 'Ana (prueba)')).toBe(true);
});

test('el almacén no ve cumpleaños; rango inválido → 400', async () => {
  expect((await api(almacen, 'get', '/api/cumpleanos')).status).toBe(403);
  expect((await api(cajero, 'get', '/api/cumpleanos?rango=anio')).status).toBe(400);
});

test('los días del rango cruzan de mes y el 29 de febrero se celebra el 28 en año no bisiesto', async () => {
  expect(Object.values(diasDelRango('semana', '2026-12-29'))).toEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04']);
  expect(diasDelRango('hoy', '2027-02-28')['02-29']).toBe('2027-02-28');
  expect(Object.keys(diasDelRango('mes', '2028-02-10'))).toHaveLength(29);
  const r = await listar({ rango: 'hoy' }, new Date(`${hoy}T18:00:00Z`));
  expect(r.hoy).toBe(hoy);
});

test('mensajes de felicitación: valores por defecto y solo el dueño los cambia', async () => {
  const conf = (await api(cajero, 'get', '/api/configuracion')).body.datos;
  expect(conf.mensajes.cumpleCliente).toContain('{cliente}');
  expect(conf.mensajes.cumpleMascota).toContain('{mascota}');
  expect((await api(cajero, 'put', '/api/configuracion').send({ mensajes: { cumpleCliente: 'X' } })).status).toBe(403);
  const r = await api(dueno, 'put', '/api/configuracion').send({ mensajes: { cumpleMascota: 'Felicidades {mascota}' } });
  expect(r.body.datos.mensajes).toMatchObject({ cumpleMascota: 'Felicidades {mascota}', cumpleCliente: conf.mensajes.cumpleCliente });
  expect((await api(dueno, 'put', '/api/configuracion').send({ mensajes: { cumpleCliente: '' } })).status).toBe(400);
});
