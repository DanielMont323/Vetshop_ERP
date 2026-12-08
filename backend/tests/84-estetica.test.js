// Estética: servicios sin inventario cobrados en caja, agenda con recordatorio, registro con próxima cita, expediente.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Cliente = require('../models/Cliente');
const Mascota = require('../models/Mascota');
const Producto = require('../models/Producto');
const Recordatorio = require('../models/Recordatorio');
const InventoryMovement = require('../models/InventoryMovement');
const precios = require('../services/precios');
const inv = require('../services/inventario');
const { conTransaccion } = require('../helpers/transaccion');
const { diaLocal } = require('../helpers/fechas');
const { sumarDias } = require('../services/recordatorios');

let A, B, dueno, cajero, cajeroB, medico, ana, firu, bano, shampoo;
const api = (s, metodo, ruta, sucursal = A) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, sucursal));
const manana = `${sumarDias(diaLocal(), 1)}T10:30`;
const recordatorio = id => Recordatorio.findById(id).setOptions({ sinAlcance: true }).lean();

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  B = await h.crearSucursal({ nombre: 'Norte' });
  dueno = await h.sesion({ rol: 'dueno' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id], vendedorAutorizado: true });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [B._id] });
  medico = await h.sesion({ rol: 'medico_responsable', sucursales: [A._id] });
  ana = await Cliente.create({ nombre: 'Ana Prueba', tipo: 'publico', listaPrecios: 'publico', whatsapp: '3110000000' });
  firu = await Mascota.create({ cliente: ana._id, nombre: 'Firu', especie: 'perro', tamano: 'mediano' });
  bano = await Producto.create({ sku: 'EST-BANO', nombre: 'Baño perro mediano', categoria: 'servicio', unidad: 'pieza', iva: 'tasa_16' });
  shampoo = await Producto.create({ sku: 'SHA', nombre: 'Shampoo', categoria: 'higiene', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: bano._id, precio: 25000 }, dueno.usuario);
  await precios.fijarPrecio({ clave: 'publico', productoId: shampoo._id, precio: 10000 }, dueno.usuario);
  await conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: shampoo._id, cantidad: 5, costoUnitario: 5000, origen: 'compra', usuario: dueno.usuario._id }, s));
  await h.abrirTurno(cajero, A);
});
afterAll(() => h.cerrar());

describe('servicios en la caja', () => {
  test('un servicio se cobra sin existencias ni movimientos de inventario; el producto normal sí descuenta', async () => {
    const res = await api(cajero, 'post', '/api/ventas').send({
      claveOperacion: randomUUID(), cliente: String(ana._id), mascota: String(firu._id),
      partidas: [{ producto: String(bano._id), cantidad: 1 }, { producto: String(shampoo._id), cantidad: 1 }],
      pagos: [{ metodo: 'efectivo', monto: 35000 }]
    });
    expect(res.status).toBe(201);
    const movs = await InventoryMovement.find({}).setOptions({ sinAlcance: true }).lean();
    expect(movs.filter(m => String(m.producto) === String(bano._id))).toHaveLength(0);
    expect(movs.filter(m => String(m.producto) === String(shampoo._id) && m.cantidad < 0)).toHaveLength(1);
  });

  test('a un servicio no se le puede dar entrada de inventario', async () => {
    await expect(conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: bano._id, cantidad: 1, costoUnitario: 1, origen: 'compra', usuario: dueno.usuario._id }, s)))
      .rejects.toThrow('no lleva inventario');
  });
});

describe('agenda y registro', () => {
  let cita;

  test('agendar crea la cita y un recordatorio de tipo cita un día antes', async () => {
    const res = await api(cajero, 'post', '/api/estetica/citas').send({ mascota: String(firu._id), fechaHora: manana, servicios: ['Baño', 'Corte de uñas'] });
    expect(res.status).toBe(201);
    cita = res.body.datos;
    expect(cita).toMatchObject({ estado: 'agendada', servicios: ['Baño', 'Corte de uñas'], mascota: { nombre: 'Firu' }, cliente: { nombre: 'Ana Prueba' } });
    const citaDoc = await require('../models/CitaEstetica').findById(cita.id).setOptions({ sinAlcance: true }).lean();
    const r = await recordatorio(citaDoc.recordatorio);
    expect(r).toMatchObject({ tipo: 'cita', fecha: sumarDias(diaLocal(), 1), diasAntes: 1, descripcion: 'Estética: Baño, Corte de uñas' });
  });

  test('la agenda es por sucursal; validaciones de fecha y permiso', async () => {
    const hoy = diaLocal();
    expect((await api(cajero, 'get', `/api/estetica/citas?desde=${hoy}&hasta=${sumarDias(hoy, 7)}`)).body.datos).toHaveLength(1);
    expect((await api(cajeroB, 'get', `/api/estetica/citas?desde=${hoy}&hasta=${sumarDias(hoy, 7)}`, B)).body.datos).toHaveLength(0);
    expect((await api(cajero, 'post', '/api/estetica/citas').send({ mascota: String(firu._id), fechaHora: '2020-01-01T10:00' })).status).toBe(400);
    expect((await api(cajero, 'post', '/api/estetica/citas').send({ mascota: String(firu._id), fechaHora: '2027-01-01 10:00' })).status).toBe(400);
    expect((await api(medico, 'post', '/api/estetica/citas').send({ mascota: String(firu._id), fechaHora: manana })).status).toBe(403);
  });

  test('reprogramar mueve el recordatorio; otra sucursal no la ve', async () => {
    const nueva = `${sumarDias(diaLocal(), 3)}T09:00`;
    const res = await api(cajero, 'patch', `/api/estetica/citas/${cita.id}`).send({ fechaHora: nueva });
    expect(res.status).toBe(200);
    const citaDoc = await require('../models/CitaEstetica').findById(cita.id).setOptions({ sinAlcance: true }).lean();
    expect((await recordatorio(citaDoc.recordatorio)).fecha).toBe(sumarDias(diaLocal(), 3));
    expect((await api(cajeroB, 'patch', `/api/estetica/citas/${cita.id}`, B).send({ notas: 'x' })).status).toBe(404);
  });

  test('registrar el servicio de la cita: la marca atendida, cierra su recordatorio y agenda la próxima', async () => {
    const res = await api(cajero, 'post', '/api/estetica/servicios').send({
      mascota: String(firu._id), cita: cita.id, servicios: ['Baño', 'Corte de uñas'], estadoPelo: 'regular', comportamiento: 'nervioso',
      hallazgos: ['nudos', 'pulgas'], condicion: 'Llegó con nudos en orejas', peso: 15000, atendio: 'Estilista Prueba',
      proximaCita: { fechaHora: `${sumarDias(diaLocal(), 30)}T11:00` }
    });
    expect(res.status).toBe(201);
    expect(res.body.datos).toMatchObject({ servicios: ['Baño', 'Corte de uñas'], hallazgos: ['nudos', 'pulgas'], atendio: 'Estilista Prueba' });
    const CitaEstetica = require('../models/CitaEstetica');
    const atendida = await CitaEstetica.findById(cita.id).setOptions({ sinAlcance: true }).lean();
    expect(atendida.estado).toBe('atendida');
    expect((await recordatorio(atendida.recordatorio)).estado).toBe('hecho');
    const proxima = await CitaEstetica.findById(res.body.datos.proximaCita).setOptions({ sinAlcance: true }).lean();
    expect(proxima).toMatchObject({ estado: 'agendada', servicios: ['Baño', 'Corte de uñas'] });
    expect((await recordatorio(proxima.recordatorio)).fecha).toBe(sumarDias(diaLocal(), 30));
    expect((await Mascota.findById(firu._id).lean()).peso).toBe(15000);
    expect((await api(cajero, 'post', '/api/estetica/servicios').send({ mascota: String(firu._id), cita: cita.id, servicios: ['Baño'] })).status).toBe(409);
  });

  test('cancelar una cita cancela su recordatorio', async () => {
    const c = (await api(cajero, 'post', '/api/estetica/citas').send({ mascota: String(firu._id), fechaHora: manana })).body.datos;
    const res = await api(cajero, 'patch', `/api/estetica/citas/${c.id}`).send({ estado: 'cancelada' });
    expect(res.body.datos.estado).toBe('cancelada');
    const doc = await require('../models/CitaEstetica').findById(c.id).setOptions({ sinAlcance: true }).lean();
    expect((await recordatorio(doc.recordatorio)).estado).toBe('cancelado');
  });

  test('el servicio aparece en el historial y en el expediente de la mascota', async () => {
    expect((await api(cajero, 'get', `/api/estetica/servicios/mascota/${firu._id}`)).body.datos).toHaveLength(1);
    const { linea } = (await api(cajero, 'get', `/api/expediente/mascota/${firu._id}`)).body.datos;
    const estetica = linea.find(i => i.tipo === 'estetica');
    expect(estetica.titulo).toBe('Baño, Corte de uñas');
    expect(estetica.detalle).toContain('pelo regular');
    expect(linea.some(i => i.tipo === 'compra')).toBe(true);
  });

  test('registrar sin próxima cita no agenda nada', async () => {
    const res = await api(cajero, 'post', '/api/estetica/servicios').send({ mascota: String(firu._id), servicios: ['Baño'] });
    expect(res.status).toBe(201);
    expect(res.body.datos.proximaCita ?? null).toBeNull();
  });
});
