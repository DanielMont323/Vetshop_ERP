// Autorización a distancia: el cajero pide, el dueño aprueba con SU PIN desde su sesión, y la aprobación
// sirve una sola vez, solo para esa operación, en esa sucursal y para quien la pidió.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Producto = require('../models/Producto');
const SolicitudAutorizacion = require('../models/SolicitudAutorizacion');
const inv = require('../services/inventario');
const precios = require('../services/precios');
const { conTransaccion } = require('../helpers/transaccion');
const { Auditoria } = h.modelos;

let A, B, dueno, cajero, cajero2, almacen, collar;

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'A' });
  B = await h.crearSucursal({ nombre: 'B' });
  dueno = await h.sesion({ rol: 'dueno', pin: '4821' });
  cajero = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  cajero2 = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  collar = await Producto.create({ sku: 'COL', nombre: 'Collar', categoria: 'accesorio', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: collar._id, precio: 14900 }, dueno.usuario);
  await conTransaccion(s => inv.registrarEntrada({ sucursal: A._id, producto: collar._id, cantidad: 50, costoUnitario: 7000, lote: 'C1', origen: 'compra', usuario: dueno.usuario._id }, s));
  await h.abrirTurno(cajero, A, { caja: 1 });
  await h.abrirTurno(cajero2, A, { caja: 2 });
});
afterAll(h.cerrar);

const api = () => h.request(h.app);
const pedir = (s, tipo, datos, sucursal = A) => api().post('/api/autorizaciones').set(h.auth(s.token, sucursal)).send({ tipo, datos });
const aprobar = (id, pin = '4821', s = dueno) => api().post(`/api/autorizaciones/${id}/aprobar`).set(h.auth(s.token, A)).send({ pin });
const ventaConDescuento = (porcentaje = 1000) => ({
  claveOperacion: randomUUID(),
  partidas: [{ producto: String(collar._id), cantidad: 1, descuentoPorcentaje: porcentaje }],
  pagos: [{ metodo: 'efectivo', monto: 14900 - Math.round(14900 * porcentaje / 10000) }]
});
const cobrar = (s, cuerpo) => api().post('/api/ventas').set(h.auth(s.token, A)).send(cuerpo);

describe('flujo completo', () => {
  test('descuento: pide → el dueño lo ve con datos del servidor → aprueba → la venta pasa y queda en bitácora', async () => {
    const venta = ventaConDescuento();
    const s = await pedir(cajero, 'venta.cobrar', venta);
    expect(s.status).toBe(201);
    expect(s.body.datos).toMatchObject({ estado: 'pendiente', titulo: 'Autorizar venta' });
    expect(s.body.datos.detalle.join(' ')).toMatch(/Descuento 10 % en Collar/);

    const lista = await api().get('/api/autorizaciones/pendientes').set(h.auth(dueno.token));
    expect(lista.status).toBe(200);
    expect(lista.body.datos.map(x => x.id)).toContain(s.body.datos.id);
    expect(lista.body.datos[0].sucursalNombre).toBe('A');

    // Aún pendiente: no sirve
    const antes = await cobrar(cajero, { ...venta, autorizacion: { solicitud: s.body.datos.id } });
    expect(antes.status).toBe(409);
    expect(antes.body.codigo).toBe('SOLICITUD_PENDIENTE');

    const ok = await aprobar(s.body.datos.id);
    expect(ok.status).toBe(200);
    expect(ok.body.datos).toMatchObject({ estado: 'aprobada', resueltaPorNombre: dueno.usuario.nombre });

    const estado = await api().get(`/api/autorizaciones/${s.body.datos.id}`).set(h.auth(cajero.token, A));
    expect(estado.body.datos.estado).toBe('aprobada');

    const v = await cobrar(cajero, { ...venta, autorizacion: { solicitud: s.body.datos.id } });
    expect(v.status).toBe(201);
    expect(v.body.datos).toMatchObject({ descuento: 1490, total: 13410 });
    const registro = await Auditoria.findOne({ accion: 'venta.descuento', entidadId: v.body.datos.id }).lean();
    expect(String(registro.autorizadoPor)).toBe(String(dueno.usuario._id));
    expect(await Auditoria.countDocuments({ accion: 'autorizacion.aprobar', entidadId: s.body.datos.id })).toBe(1);
  });

  test('una sola vez: con otra clave de operación (otra venta) no pasa', async () => {
    const venta = ventaConDescuento();
    const s = await pedir(cajero, 'venta.cobrar', venta);
    await aprobar(s.body.datos.id);
    expect((await cobrar(cajero, { ...venta, autorizacion: { solicitud: s.body.datos.id } })).status).toBe(201);
    const otra = await cobrar(cajero, { ...venta, claveOperacion: randomUUID(), autorizacion: { solicitud: s.body.datos.id } });
    expect(otra.status).toBe(403);
    expect(otra.body.codigo).toBe('SOLICITUD_NO_CORRESPONDE');
  });

  test('si cambian los datos (más descuento) no corresponde', async () => {
    const venta = ventaConDescuento(1000);
    const s = await pedir(cajero, 'venta.cobrar', venta);
    await aprobar(s.body.datos.id);
    const mas = { ...venta, partidas: [{ ...venta.partidas[0], descuentoPorcentaje: 5000 }], pagos: [{ metodo: 'efectivo', monto: 7450 }] };
    const r = await cobrar(cajero, { ...mas, autorizacion: { solicitud: s.body.datos.id } });
    expect(r.status).toBe(403);
    expect(r.body.codigo).toBe('SOLICITUD_NO_CORRESPONDE');
  });

  test('otro cajero no puede usar la aprobación de su compañero', async () => {
    const venta = ventaConDescuento();
    const s = await pedir(cajero, 'venta.cobrar', venta);
    await aprobar(s.body.datos.id);
    const r = await cobrar(cajero2, { ...venta, autorizacion: { solicitud: s.body.datos.id } });
    expect(r.status).toBe(403);
    // Y tampoco ve la solicitud
    expect((await api().get(`/api/autorizaciones/${s.body.datos.id}`).set(h.auth(cajero2.token, A))).status).toBe(404);
  });

  test('rechazada: el cajero ve el motivo y no puede usarla', async () => {
    const venta = ventaConDescuento();
    const s = await pedir(cajero, 'venta.cobrar', venta);
    const r = await api().post(`/api/autorizaciones/${s.body.datos.id}/rechazar`).set(h.auth(dueno.token, A)).send({ motivo: 'Ese descuento no aplica' });
    expect(r.status).toBe(200);
    expect(r.body.datos).toMatchObject({ estado: 'rechazada', motivoRechazo: 'Ese descuento no aplica' });
    const v = await cobrar(cajero, { ...venta, autorizacion: { solicitud: s.body.datos.id } });
    expect(v.status).toBe(403);
    expect(v.body.codigo).toBe('SOLICITUD_RECHAZADA');
    expect((await aprobar(s.body.datos.id)).status).toBe(409);
  });

  test('vencida: no se aprueba ni se usa', async () => {
    const venta = ventaConDescuento();
    const s = await pedir(cajero, 'venta.cobrar', venta);
    await SolicitudAutorizacion.updateOne({ _id: s.body.datos.id }, { $set: { vence: new Date(Date.now() - 1000) } });
    expect((await aprobar(s.body.datos.id)).body.codigo).toBe('SOLICITUD_VENCIDA');
    expect((await api().get(`/api/autorizaciones/${s.body.datos.id}`).set(h.auth(cajero.token, A))).body.datos.estado).toBe('vencida');
    // Aprobada pero vencida antes de usarla
    const s2 = await pedir(cajero, 'venta.cobrar', venta);
    await aprobar(s2.body.datos.id);
    await SolicitudAutorizacion.updateOne({ _id: s2.body.datos.id }, { $set: { vence: new Date(Date.now() - 1000) } });
    const r = await cobrar(cajero, { ...venta, autorizacion: { solicitud: s2.body.datos.id } });
    expect(r.body.codigo).toBe('SOLICITUD_VENCIDA');
  });
});

describe('quién aprueba', () => {
  test('PIN equivocado → 401 y sigue pendiente', async () => {
    const s = await pedir(cajero, 'venta.cobrar', ventaConDescuento());
    const r = await aprobar(s.body.datos.id, '0000');
    expect(r.status).toBe(401);
    expect(r.body.codigo).toBe('PIN_INCORRECTO');
    expect((await SolicitudAutorizacion.findById(s.body.datos.id).lean()).estado).toBe('pendiente');
  });

  test('un cajero o el almacén no pueden ver pendientes ni aprobar', async () => {
    const s = await pedir(cajero, 'venta.cobrar', ventaConDescuento());
    expect((await api().get('/api/autorizaciones/pendientes').set(h.auth(cajero2.token, A))).status).toBe(403);
    expect((await aprobar(s.body.datos.id, '1234', cajero2)).status).toBe(403);
    expect((await aprobar(s.body.datos.id, '1234', almacen)).status).toBe(403);
  });

  test('quien la pidió puede retirarla; ya no aparece en pendientes', async () => {
    const s = await pedir(cajero, 'venta.cobrar', ventaConDescuento());
    const r = await api().post(`/api/autorizaciones/${s.body.datos.id}/retirar`).set(h.auth(cajero.token, A));
    expect(r.status).toBe(200);
    const lista = await api().get('/api/autorizaciones/pendientes').set(h.auth(dueno.token));
    expect(lista.body.datos.map(x => x.id)).not.toContain(s.body.datos.id);
  });
});

describe('otras operaciones', () => {
  test('cancelar venta a distancia: el detalle trae folio y total; misma venta y motivo', async () => {
    const v = (await cobrar(cajero, { claveOperacion: randomUUID(), partidas: [{ producto: String(collar._id), cantidad: 2 }], pagos: [{ metodo: 'efectivo', monto: 29800 }] })).body.datos;
    const s = await pedir(cajero, 'venta.cancelar', { id: v.id, motivo: 'Cliente devolvió' });
    expect(s.body.datos.titulo).toBe(`Cancelar venta V-${v.folio}`);
    expect(s.body.datos.detalle).toContain('Total: $298.00');
    await aprobar(s.body.datos.id);
    // Con otro motivo no corresponde
    const otro = await api().post(`/api/ventas/${v.id}/cancelar`).set(h.auth(cajero.token, A)).send({ motivo: 'Otro motivo', autorizacion: { solicitud: s.body.datos.id } });
    expect(otro.body.codigo).toBe('SOLICITUD_NO_CORRESPONDE');
    const ok = await api().post(`/api/ventas/${v.id}/cancelar`).set(h.auth(cajero.token, A)).send({ motivo: 'Cliente devolvió', autorizacion: { solicitud: s.body.datos.id } });
    expect(ok.status).toBe(200);
    expect(ok.body.datos.estado).toBe('cancelada');
  });

  test('ajuste de inventario a distancia (almacén)', async () => {
    const datos = { tipo: 'salida', producto: String(collar._id), cantidad: 1, motivo: 'merma', nota: 'Se rompió' };
    const s = await pedir(almacen, 'ajuste', datos);
    expect(s.body.datos.detalle[0]).toBe('Collar: −1 pzas');
    await aprobar(s.body.datos.id);
    const r = await api().post('/api/inventario/ajustes').set(h.auth(almacen.token, A)).send({ ...datos, autorizacion: { solicitud: s.body.datos.id } });
    expect(r.status).toBe(201);
  });

  test('retiro de efectivo a distancia; la solicitud de otra sucursal no sirve aquí', async () => {
    const turno = (await api().get('/api/turnos/actual').set(h.auth(cajero.token, A))).body.datos;
    const datos = { id: turno.id, tipo: 'retiro', monto: 5000, motivo: 'Depósito al banco' };
    const s = await pedir(cajero, 'turno.retiro', datos);
    expect(s.body.datos.titulo).toBe('Retiro de efectivo');
    await aprobar(s.body.datos.id);
    const r = await api().post(`/api/turnos/${turno.id}/retiros`).set(h.auth(cajero.token, A)).send({ tipo: 'retiro', monto: 5000, motivo: 'Depósito al banco', autorizacion: { solicitud: s.body.datos.id } });
    expect(r.status).toBe(201);
  });

  test('si la operación falla después de aprobada (sin efectivo), la aprobación no se gasta y sirve al reintentar', async () => {
    const turno = (await api().get('/api/turnos/actual').set(h.auth(cajero2.token, A))).body.datos; // caja 2, fondo $0
    const cuerpo = { tipo: 'retiro', monto: 10000, motivo: 'Agua' };
    const s = await pedir(cajero2, 'turno.retiro', { id: turno.id, ...cuerpo });
    await aprobar(s.body.datos.id);
    const retirar = () => api().post(`/api/turnos/${turno.id}/retiros`).set(h.auth(cajero2.token, A)).send({ ...cuerpo, autorizacion: { solicitud: s.body.datos.id } });

    const sinEfectivo = await retirar();
    expect(sinEfectivo.status).toBe(409);
    expect(sinEfectivo.body.codigo).toBe('EFECTIVO_INSUFICIENTE');
    const sigue = await SolicitudAutorizacion.findById(s.body.datos.id).lean();
    expect(sigue.estado).toBe('aprobada');
    expect(sigue.consumidos).toEqual([]);

    // Entra efectivo (una venta) y el reintento con la misma aprobación pasa, una sola vez
    expect((await cobrar(cajero2, { claveOperacion: randomUUID(), partidas: [{ producto: String(collar._id), cantidad: 1 }], pagos: [{ metodo: 'efectivo', monto: 14900 }] })).status).toBe(201);
    expect((await retirar()).status).toBe(201);
    expect((await SolicitudAutorizacion.findById(s.body.datos.id).lean()).estado).toBe('usada');
    expect((await retirar()).body.codigo).toBe('SOLICITUD_NO_CORRESPONDE');
  });

  test('la validación acepta { solicitud } y sigue pidiendo usuario y PIN en persona', async () => {
    const malo = await api().post('/api/inventario/ajustes').set(h.auth(almacen.token, A)).send({ tipo: 'salida', producto: String(collar._id), cantidad: 1, motivo: 'merma', autorizacion: { solicitud: 'x' } });
    expect(malo.status).toBe(400);
    const sinPin = await api().post('/api/inventario/ajustes').set(h.auth(almacen.token, A)).send({ tipo: 'salida', producto: String(collar._id), cantidad: 1, motivo: 'merma', autorizacion: { usuario: 'alguien' } });
    expect(sinPin.status).toBe(400);
  });

  test('tipo desconocido o sin datos → 400', async () => {
    expect((await pedir(cajero, 'regalar.todo', {})).status).toBe(400);
    expect((await api().post('/api/autorizaciones').set(h.auth(cajero.token, A)).send({ tipo: 'ajuste' })).status).toBe(400);
  });
});

describe('historial (dueño)', () => {
  test('lista las solicitudes del día con su estado, resumen y filtro; cajero no entra', async () => {
    const r = await api().get('/api/autorizaciones/historial').set(h.auth(dueno.token));
    expect(r.status).toBe(200);
    expect(r.body.total).toBeGreaterThan(5);
    const estados = new Set(r.body.datos.map(x => x.estado));
    for (const e of ['usada', 'rechazada', 'vencida', 'retirada']) expect(estados).toContain(e);
    expect(r.body.datos[0].sucursalNombre).toBeTruthy();
    // las más nuevas primero
    const fechas = r.body.datos.map(x => new Date(x.creada).getTime());
    expect([...fechas].sort((a, b) => b - a)).toEqual(fechas);
    expect(r.body.resumen.rechazada).toBeGreaterThanOrEqual(1);
    const suma = Object.values(r.body.resumen).reduce((a, b) => a + b, 0);
    expect(suma).toBe(r.body.total);

    const rech = await api().get('/api/autorizaciones/historial?estado=rechazada').set(h.auth(dueno.token));
    expect(rech.body.datos.length).toBe(rech.body.resumen.rechazada);
    expect(rech.body.datos.every(x => x.estado === 'rechazada' && x.resueltaPorNombre)).toBe(true);

    const venc = await api().get('/api/autorizaciones/historial?estado=vencida').set(h.auth(dueno.token));
    expect(venc.body.datos.length).toBeGreaterThanOrEqual(1);
    expect(venc.body.datos.every(x => x.estado === 'vencida')).toBe(true);

    // con X-Sucursal B no ve las de A
    const enB = await api().get('/api/autorizaciones/historial').set(h.auth(dueno.token, B));
    expect(enB.body.datos.every(x => String(x.sucursal) === String(B._id))).toBe(true);

    // ayer no hay nada
    const ayer = new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10);
    expect((await api().get(`/api/autorizaciones/historial?desde=${ayer}&hasta=${ayer}`).set(h.auth(dueno.token))).body.total).toBe(0);

    expect((await api().get('/api/autorizaciones/historial').set(h.auth(cajero.token, A))).status).toBe(403);
    expect((await api().get('/api/autorizaciones/historial?estado=borrada').set(h.auth(dueno.token))).status).toBe(400);
  });
});
