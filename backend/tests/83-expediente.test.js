// Expediente clínico: visitas, compras marcadas para la mascota y línea de tiempo.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Cliente = require('../models/Cliente');
const Mascota = require('../models/Mascota');
const Producto = require('../models/Producto');
const Receta = require('../models/Receta');
const inv = require('../services/inventario');
const precios = require('../services/precios');
const { conTransaccion } = require('../helpers/transaccion');
const { diaLocal } = require('../helpers/fechas');

let A, dueno, cajero, medico, almacen, ana, luna, toby, beto, solo, croqueta;
const api = (s, metodo, ruta) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, A));
const vender = extra => api(cajero, 'post', '/api/ventas').send({
  claveOperacion: randomUUID(), partidas: [{ producto: String(croqueta._id), cantidad: 1 }], pagos: [{ metodo: 'efectivo', monto: 50000 }], ...extra
});

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  dueno = await h.sesion({ rol: 'dueno' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id], vendedorAutorizado: true });
  medico = await h.sesion({ rol: 'medico_responsable', sucursales: [A._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  ana = await Cliente.create({ nombre: 'Ana Prueba', tipo: 'publico', listaPrecios: 'publico', whatsapp: '3110000000' });
  beto = await Cliente.create({ nombre: 'Beto Prueba', tipo: 'publico', listaPrecios: 'publico' });
  luna = await Mascota.create({ cliente: ana._id, nombre: 'Luna', especie: 'perro' });
  toby = await Mascota.create({ cliente: ana._id, nombre: 'Toby', especie: 'perro' });
  solo = await Mascota.create({ cliente: beto._id, nombre: 'Solo', especie: 'gato' });
  croqueta = await Producto.create({ sku: 'CRO', nombre: 'Croqueta', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_0' });
  await precios.fijarPrecio({ clave: 'publico', productoId: croqueta._id, precio: 50000 }, dueno.usuario);
  await conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: croqueta._id, cantidad: 20, costoUnitario: 30000, origen: 'compra', usuario: dueno.usuario._id }, s));
  await h.abrirTurno(cajero, A);
});
afterAll(() => h.cerrar());

describe('visitas', () => {
  test('el médico registra una visita de gestación: actualiza el peso; quién atendió por omisión es él', async () => {
    const res = await api(medico, 'post', '/api/expediente/visitas').send({
      mascota: String(luna._id), motivo: 'gestacion', condicion: 'Llegó tranquila, buen apetito', peso: 12500,
      indicaciones: 'Alimento de cachorro', fechaProbableParto: '2027-01-20'
    });
    expect(res.status).toBe(201);
    expect(res.body.datos).toMatchObject({ motivo: 'gestacion', peso: 12500, atendio: medico.usuario.nombre, fechaProbableParto: '2027-01-20' });
    expect((await Mascota.findById(luna._id).lean()).peso).toBe(12500);
  });

  test('validaciones: motivo, fecha futura, parto fuera de gestación, almacén sin permiso', async () => {
    const base = { mascota: String(luna._id), motivo: 'revision' };
    expect((await api(cajero, 'post', '/api/expediente/visitas').send({ ...base, motivo: 'baile' })).status).toBe(400);
    expect((await api(cajero, 'post', '/api/expediente/visitas').send({ ...base, fecha: new Date(Date.now() + 86400000).toISOString() })).status).toBe(400);
    expect((await api(cajero, 'post', '/api/expediente/visitas').send({ ...base, fechaProbableParto: '2027-01-01' })).status).toBe(400);
    expect((await api(almacen, 'post', '/api/expediente/visitas').send(base)).status).toBe(403);
  });

  test('anular una visita la deja en el expediente tachada', async () => {
    const v = (await api(cajero, 'post', '/api/expediente/visitas').send({ mascota: String(luna._id), motivo: 'otro', atendio: 'Estilista' })).body.datos;
    const res = await api(cajero, 'post', `/api/expediente/visitas/${v.id}/anular`).send({ motivo: 'Mascota equivocada' });
    expect(res.body.datos.anulada).toBe(true);
    expect((await api(cajero, 'post', `/api/expediente/visitas/${v.id}/anular`).send({ motivo: 'otra vez' })).status).toBe(409);
  });
});

describe('compras para la mascota', () => {
  test('la venta se marca con la mascota del cliente; una mascota ajena se rechaza', async () => {
    const res = await vender({ cliente: String(ana._id), mascota: String(luna._id) });
    expect(res.status).toBe(201);
    expect(res.body.datos.venta?.mascota || res.body.datos.mascota).toMatchObject({ nombre: 'Luna' });
    expect((await vender({ cliente: String(ana._id), mascota: String(solo._id) })).status).toBe(400);
    expect((await vender({ mascota: String(luna._id) })).status).toBe(400); // público en general
  });

  test('con varias mascotas solo cuentan las compras marcadas; con una sola, todas las del cliente', async () => {
    await vender({ cliente: String(ana._id) }); // sin marcar
    await vender({ cliente: String(beto._id) }); // Beto tiene solo a «Solo»
    const lunaExp = (await api(cajero, 'get', `/api/expediente/mascota/${luna._id}`)).body.datos;
    expect(lunaExp.linea.filter(i => i.tipo === 'compra')).toHaveLength(1);
    const tobyExp = (await api(cajero, 'get', `/api/expediente/mascota/${toby._id}`)).body.datos;
    expect(tobyExp.linea.filter(i => i.tipo === 'compra')).toHaveLength(0);
    const soloExp = (await api(cajero, 'get', `/api/expediente/mascota/${solo._id}`)).body.datos;
    expect(soloExp.linea.filter(i => i.tipo === 'compra')).toHaveLength(1);
  });
});

describe('línea de tiempo', () => {
  test('junta visitas, carnet y recetas del paciente con el teléfono del cliente, la más reciente primero', async () => {
    await api(cajero, 'post', '/api/carnet').send({ mascota: String(luna._id), tipo: 'vacuna', fecha: diaLocal(), nombre: 'Rabia' });
    const receta = { fechaReceta: new Date(), medico: { nombre: 'MVZ Prueba', cedula: '1' }, paciente: { nombre: 'luna', especie: 'Perro' }, partidas: [{ producto: croqueta._id, sku: 'CRO', nombre: 'Croqueta', unidad: 'pieza', cantidadPrescrita: 1 }], sucursal: A._id, usuario: dueno.usuario._id };
    await Receta.create({ ...receta, folio: 1, propietario: { nombre: 'Ana', telefono: '311 000 0000' } });
    await Receta.create({ ...receta, folio: 2, propietario: { nombre: 'Otra', telefono: '3119999999' } });
    const { linea, propietario } = (await api(cajero, 'get', `/api/expediente/mascota/${luna._id}`)).body.datos;
    expect(propietario).toBe('Ana Prueba');
    const tipos = linea.map(i => i.tipo);
    expect(tipos.filter(t => t === 'visita')).toHaveLength(2);
    expect(tipos).toContain('vacuna');
    expect(linea.filter(i => i.tipo === 'receta').map(i => i.titulo)).toEqual(['Receta R-1 · MVZ Prueba']);
    const fechas = linea.map(i => new Date(i.fecha).getTime());
    expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
  });
});
