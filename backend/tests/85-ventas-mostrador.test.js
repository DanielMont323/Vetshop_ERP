// «Ventas de mostrador»: el dueño habilita a un médico (o almacén) para cobrar en caja como un cajero normal.
const { randomUUID } = require('crypto');
const h = require('./helpers/app');
const Cliente = require('../models/Cliente');
const Producto = require('../models/Producto');
const precios = require('../services/precios');
const { tienePermiso, permisosDe } = require('../config/permisos');

let A, dueno, medico, almacen, publico, clinica, consulta;
const api = (s, metodo, ruta) => h.request(h.app)[metodo](ruta).set(h.auth(s.token, A));
const venta = cliente => ({
  claveOperacion: randomUUID(), ...(cliente && { cliente: String(cliente._id) }),
  partidas: [{ producto: String(consulta._id), cantidad: 1 }], pagos: [{ metodo: 'efectivo', monto: 30000 }]
});

beforeAll(async () => {
  await h.resetDb();
  A = await h.crearSucursal({ nombre: 'Centro' });
  dueno = await h.sesion({ rol: 'dueno' });
  medico = await h.sesion({ rol: 'medico_responsable', sucursales: [A._id] });
  almacen = await h.sesion({ rol: 'almacen', sucursales: [A._id] });
  publico = await Cliente.create({ nombre: 'Ana Mostrador', tipo: 'publico', listaPrecios: 'publico' });
  clinica = await Cliente.create({ nombre: 'Clínica X', tipo: 'clinica', listaPrecios: 'clinica' });
  consulta = await Producto.create({ sku: 'SRV-1', nombre: 'Servicio de prueba', categoria: 'servicio', unidad: 'pieza', iva: 'tasa_16' });
  await precios.fijarPrecio({ clave: 'publico', productoId: consulta._id, precio: 30000 }, dueno.usuario);
  await precios.fijarPrecio({ clave: 'clinica', productoId: consulta._id, precio: 30000 }, dueno.usuario);
});
afterAll(() => h.cerrar());

describe('permisos', () => {
  test('sin la casilla, el médico no cobra; con ella tiene los permisos de caja de un cajero normal', () => {
    const m = { rol: 'medico_responsable' };
    expect(tienePermiso(m, 'ventas:cobrar')).toBe(false);
    const conCaja = { rol: 'medico_responsable', ventasMostrador: true };
    for (const p of ['ventas:cobrar', 'ventas:ver_propias_del_dia', 'corte:capturar_conteo', 'clientes:registrar']) expect(tienePermiso(conCaja, p)).toBe(true);
    expect(tienePermiso(conCaja, 'ventas:clientes_registrados')).toBe(false);
    expect(tienePermiso(conCaja, 'credito:vender')).toBe(false);
    expect(permisosDe(conCaja)).toEqual(expect.arrayContaining(['recetas:validar', 'ventas:cobrar']));
    // la casilla no aplica a otros roles
    expect(tienePermiso({ rol: 'cajero', ventasMostrador: true, vendedorAutorizado: false }, 'credito:vender')).toBe(false);
  });
});

describe('flujo', () => {
  test('el dueño activa la casilla y el médico abre turno, cobra a público y ve sus ventas', async () => {
    expect((await api(medico, 'post', '/api/turnos').send({ caja: 1, fondo: 0 })).status).toBe(403);
    const res = await api(dueno, 'patch', `/api/usuarios/${medico.usuario._id}`).send({ ventasMostrador: true });
    expect(res.status).toBe(200);
    expect(res.body.datos.ventasMostrador).toBe(true);
    const perfil = await api(medico, 'get', '/api/auth/me');
    expect(perfil.body.datos.permisos).toEqual(expect.arrayContaining(['ventas:cobrar', 'recetas:validar']));
    await h.abrirTurno(medico, A, { caja: 2 });
    expect((await api(medico, 'post', '/api/ventas').send(venta())).status).toBe(201);
    expect((await api(medico, 'post', '/api/ventas').send(venta(publico))).status).toBe(201);
    const lista = await api(medico, 'get', '/api/ventas');
    expect(lista.status).toBe(200);
  });

  test('con la casilla solo vende a clientes de mostrador, como el cajero sin «vendedor autorizado»', async () => {
    const res = await api(medico, 'post', '/api/ventas').send(venta(clinica));
    expect(res.status).toBeGreaterThanOrEqual(400);
    const busqueda = await api(medico, 'get', '/api/clientes?q=Cl%C3%ADnica');
    expect(busqueda.body.datos.map(c => c.nombre)).not.toContain('Clínica X');
  });

  test('almacén también puede tenerla; al quitarla deja de cobrar', async () => {
    await api(dueno, 'patch', `/api/usuarios/${almacen.usuario._id}`).send({ ventasMostrador: true });
    expect((await api(almacen, 'post', '/api/turnos').send({ caja: 3, fondo: 0 })).status).toBe(201);
    await api(dueno, 'patch', `/api/usuarios/${almacen.usuario._id}`).send({ ventasMostrador: false });
    expect((await api(almacen, 'post', '/api/ventas').send(venta())).status).toBe(403);
  });
});
