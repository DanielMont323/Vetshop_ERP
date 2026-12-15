// Avisos del dueño a sus trabajadores: a personas o a una sucursal (por rol), programados, quién los leyó.
const h = require('./helpers/app');
const Aviso = require('../models/Aviso');
const { diaLocal } = require('../helpers/fechas');
const { sumarDias } = require('../services/recordatorios');

let A, B, dueno, cajeroA, medicoA, cajeroB;
const api = (s, metodo, ruta) => h.request(h.app)[metodo](ruta).set(h.auth(s.token));
const campanita = async s => (await api(s, 'get', '/api/avisos')).body;

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  B = await h.crearSucursal({ nombre: 'Norte' });
  dueno = await h.sesion({ rol: 'dueno' });
  cajeroA = await h.sesion({ rol: 'cajero', sucursales: [A._id] });
  medicoA = await h.sesion({ rol: 'medico_responsable', sucursales: [A._id] });
  cajeroB = await h.sesion({ rol: 'cajero', sucursales: [B._id] });
});
afterAll(() => h.cerrar());

describe('enviar', () => {
  test('solo el dueño envía avisos', async () => {
    const res = await api(cajeroA, 'post', '/api/avisos/mensajes').send({ titulo: 'Hola', sucursal: String(A._id) });
    expect(res.status).toBe(403);
  });

  test('a una sucursal: llega a sus trabajadores (no al dueño ni a otra sucursal) y el dueño ve quién lo leyó', async () => {
    const res = await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'Contar la caja antes de las 9', texto: 'Hoy viene el contador.\nGracias', sucursal: String(A._id) });
    expect(res.status).toBe(201);
    expect(res.body.datos.para.map(p => p.nombre).sort()).toEqual([cajeroA.usuario.nombre, medicoA.usuario.nombre].sort());
    const c = await campanita(cajeroA);
    expect(c.sinLeer).toBe(1);
    expect(c.datos[0]).toMatchObject({ tipo: 'mensaje', titulo: 'Contar la caja antes de las 9', detalle: ['Hoy viene el contador.', 'Gracias', `— ${dueno.usuario.nombre}`] });
    expect((await campanita(cajeroB)).sinLeer).toBe(0);
    expect((await campanita(dueno)).datos.some(a => a.tipo === 'mensaje')).toBe(false);
    await api(cajeroA, 'post', `/api/avisos/${c.datos[0].id}/leido`);
    const enviados = (await api(dueno, 'get', '/api/avisos/mensajes')).body.datos;
    expect(enviados[0]).toMatchObject({ leidos: 1, programado: false });
    expect(enviados[0].para.find(p => p.nombre === cajeroA.usuario.nombre).leido).toBe(true);
  });

  test('a una sucursal solo para un rol, o a personas concretas', async () => {
    const r1 = await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'Revisen el refrigerador', sucursal: String(A._id), roles: ['medico_responsable'] });
    expect(r1.body.datos.para).toHaveLength(1);
    const r2 = await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'Pasa a la oficina', usuarios: [String(cajeroB.usuario._id)] });
    expect(r2.body.datos.para.map(p => p.nombre)).toEqual([cajeroB.usuario.nombre]);
    expect((await campanita(cajeroB)).datos[0].titulo).toBe('Pasa a la oficina');
  });

  test('sin destinatarios o con fecha muy lejana se rechaza', async () => {
    expect((await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'X' })).status).toBe(400);
    expect((await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'X', sucursal: String(A._id), fecha: sumarDias(diaLocal(), 45) })).status).toBe(400);
  });
});

describe('programados y borrar', () => {
  test('con fecha futura no aparece todavía; al llegar la fecha sí', async () => {
    const res = await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'Inventario el lunes', usuarios: [String(medicoA.usuario._id)], fecha: sumarDias(diaLocal(), 3) });
    expect(res.status).toBe(201);
    expect(res.body.datos.programado).toBe(true);
    expect((await campanita(medicoA)).datos.some(a => a.titulo === 'Inventario el lunes')).toBe(false);
    await Aviso.updateOne({ _id: res.body.datos.id }, { $set: { visibleDesde: new Date(Date.now() - 1000) } });
    expect((await campanita(medicoA)).datos.some(a => a.titulo === 'Inventario el lunes')).toBe(true);
  });

  test('el dueño borra su aviso y desaparece de la campanita', async () => {
    const res = await api(dueno, 'post', '/api/avisos/mensajes').send({ titulo: 'Aviso equivocado', usuarios: [String(cajeroB.usuario._id)] });
    expect((await api(dueno, 'delete', `/api/avisos/mensajes/${res.body.datos.id}`)).status).toBe(200);
    expect((await campanita(cajeroB)).datos.some(a => a.titulo === 'Aviso equivocado')).toBe(false);
    expect((await api(dueno, 'delete', `/api/avisos/mensajes/${res.body.datos.id}`)).status).toBe(404);
  });
});
