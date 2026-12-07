// Matriz de permisos (config/permisos.js) y middleware requirePermiso.
const { MATRIZ, PERMISOS, ROLES, tienePermiso, permisosDe } = require('../config/permisos');
const { requirePermiso } = require('../middleware/permisos');

test('los 4 roles del plan', () => {
  expect([...ROLES].sort()).toEqual(['almacen', 'cajero', 'dueno', 'medico_responsable']);
});

test('cajero: vender (también a crédito), recibir abonos, ver sus ventas del día, existencias, conteo de corte, catálogo, recetas, temperaturas, facturar, registrar clientes', () => {
  expect([...MATRIZ.cajero].sort()).toEqual([
    'cadena_frio:capturar', 'carnet:registrar', 'catalogo:ver', 'clientes:registrar', 'cobranza:registrar_abono', 'corte:capturar_conteo', 'credito:vender', 'estetica:registrar', 'existencias:ver',
    'expediente:registrar', 'facturacion:emitir', 'recetas:capturar', 'traspasos:recibir', 'ventas:clientes_registrados', 'ventas:cobrar', 'ventas:ver_propias_del_dia'
  ]);
});

test('cajero sin «vendedor autorizado»: sin clientes registrados, crédito ni abonos; con la marca, todo lo del rol', () => {
  const normal = { rol: 'cajero', vendedorAutorizado: false };
  for (const p of ['ventas:clientes_registrados', 'credito:vender', 'cobranza:registrar_abono']) expect(tienePermiso(normal, p)).toBe(false);
  expect(tienePermiso(normal, 'ventas:cobrar')).toBe(true);
  expect(tienePermiso(normal, 'clientes:registrar')).toBe(true);
  expect(permisosDe({ rol: 'cajero', vendedorAutorizado: true }).sort()).toEqual([...MATRIZ.cajero].sort());
  expect(tienePermiso({ rol: 'dueno' }, 'credito:vender')).toBe(true); // la marca solo aplica a cajeros
});

test('almacén: entradas/salidas, recepción, traspasos, conteo físico (y ver existencias)', () => {
  for (const p of ['inventario:entradas', 'inventario:salidas', 'recepcion:registrar', 'traspasos:gestionar', 'conteo_fisico:capturar', 'cadena_frio:capturar']) {
    expect(tienePermiso('almacen', p)).toBe(true);
  }
  expect(tienePermiso('almacen', 'ventas:cobrar')).toBe(false);
});

test('médico responsable: recetas, ver existencias y catálogo, registrar temperaturas; nada más', () => {
  expect(permisosDe('medico_responsable').sort()).toEqual(['cadena_frio:capturar', 'carnet:registrar', 'catalogo:ver', 'existencias:ver', 'expediente:registrar', 'recetas:capturar', 'recetas:validar']);
});

test('dueño: todo, incluidas las autorizaciones', () => {
  for (const p of PERMISOS) expect(tienePermiso('dueno', p)).toBe(true);
  for (const p of ['autorizar:descuento', 'autorizar:cancelacion', 'autorizar:ajuste_inventario', 'autorizar:cambio_forma_pago', 'autorizar:diferencia_corte']) {
    expect(tienePermiso('dueno', p)).toBe(true);
    for (const rol of ['cajero', 'almacen', 'medico_responsable']) expect(tienePermiso(rol, p)).toBe(false);
  }
});

test('catalogo:ver lo tienen los 4 roles; catalogo:gestionar solo el dueño', () => {
  for (const rol of ROLES) expect(tienePermiso(rol, 'catalogo:ver')).toBe(true);
  for (const rol of ['cajero', 'almacen', 'medico_responsable']) expect(tienePermiso(rol, 'catalogo:gestionar')).toBe(false);
});

test('nadie más que el dueño gestiona usuarios y sucursales', () => {
  for (const rol of ['cajero', 'almacen', 'medico_responsable']) {
    expect(tienePermiso(rol, 'usuarios:gestionar')).toBe(false);
    expect(tienePermiso(rol, 'sucursales:gestionar')).toBe(false);
  }
});

test('rol desconocido no tiene permisos', () => {
  expect(tienePermiso('admin', 'ventas:cobrar')).toBe(false);
  expect(permisosDe('admin')).toEqual([]);
});

describe('requirePermiso', () => {
  const ejecutar = (mw, user) => new Promise(resolve => mw({ user }, {}, resolve));

  test('un permiso con errata falla al ARRANCAR, no en producción', () => {
    expect(() => requirePermiso('ventas:cobar')).toThrow(/desconocido/);
    expect(() => requirePermiso()).toThrow();
  });

  test('deja pasar con el permiso; 403 sin él; 401 sin usuario', async () => {
    const mw = requirePermiso('ventas:cobrar');
    expect(await ejecutar(mw, { rol: 'cajero' })).toBeUndefined();
    expect(await ejecutar(mw, { rol: 'almacen' })).toMatchObject({ status: 403 });
    expect(await ejecutar(mw, undefined)).toMatchObject({ status: 401 });
  });

  test('varios permisos: exige todos', async () => {
    const mw = requirePermiso('existencias:ver', 'ventas:cobrar');
    expect(await ejecutar(mw, { rol: 'cajero' })).toBeUndefined();
    expect(await ejecutar(mw, { rol: 'medico_responsable' })).toMatchObject({ status: 403 });
  });
});
