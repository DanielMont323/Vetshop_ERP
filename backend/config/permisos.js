// Matriz de permisos por rol. Un permiso es "modulo:accion".
// requirePermiso() rechaza al arrancar cualquier permiso que no esté en PERMISOS (evita erratas).

const ROLES = ['cajero', 'almacen', 'medico_responsable', 'dueno'];

// Roles que tienen PIN de autorización (para descuentos, cancelaciones, recetas…)
const ROLES_CON_PIN = ['dueno', 'medico_responsable'];

const PERMISOS = [
  // Caja / ventas
  'ventas:cobrar',
  'ventas:ver_propias_del_dia',
  'ventas:ver_todas',
  // Vender a clientes registrados (clínicas, veterinarias, crédito); sin él, solo «Público en general»
  'ventas:clientes_registrados',
  'corte:capturar_conteo',
  // Crédito y cobranza
  'credito:vender',
  'cobranza:registrar_abono',
  'cobranza:ver',
  // Catálogo (productos y listas de precios)
  'catalogo:ver',
  // Inventario
  'existencias:ver',
  'inventario:entradas',
  'inventario:salidas',
  'recepcion:registrar',
  'traspasos:gestionar',
  // Ver y recibir los traspasos que llegan a su sucursal (cajero)
  'traspasos:recibir',
  'conteo_fisico:capturar',
  'conteo_fisico:aplicar',
  // Cadena de frío
  'cadena_frio:capturar',
  'cadena_frio:gestionar_equipos',
  // Recetas
  'recetas:capturar',
  'recetas:validar',
  // Autorizaciones (con PIN del dueño)
  'autorizar:descuento',
  'autorizar:cancelacion',
  'autorizar:ajuste_inventario',
  'autorizar:cambio_forma_pago',
  'autorizar:diferencia_corte',
  'autorizar:retiro_efectivo',
  'autorizar:credito_excedido',
  'turnos:ver_todos',
  // Administración
  'usuarios:gestionar',
  'sucursales:gestionar',
  'catalogo:gestionar',
  'clientes:gestionar',
  'cuentas_pagar:gestionar',
  'metas:gestionar',
  'configuracion:gestionar',
  // Mandar avisos (campanita) a los trabajadores
  'avisos:enviar',
  // Clientes: alta rápida y datos de contacto desde la caja (el crédito y la lista de precios siguen siendo del dueño)
  'clientes:registrar',
  // Carnet digital de la mascota: vacunas y desparasitaciones
  'carnet:registrar',
  // Expediente clínico: visitas y línea de tiempo de la mascota
  'expediente:registrar',
  // Estética: agenda de citas y registro de servicios
  'estetica:registrar',
  // Facturación (CFDI)
  'facturacion:emitir',
  'facturacion:cancelar',
  'auditoria:ver',
  'reportes:ver'
];

const MATRIZ = {
  cajero: [
    'ventas:cobrar', 'ventas:ver_propias_del_dia', 'ventas:clientes_registrados', 'existencias:ver', 'corte:capturar_conteo', 'catalogo:ver', 'recetas:capturar',
    'credito:vender', 'cobranza:registrar_abono', 'cadena_frio:capturar', 'facturacion:emitir', 'clientes:registrar',
    'traspasos:recibir', 'carnet:registrar', 'expediente:registrar', 'estetica:registrar'
  ],
  almacen: [
    'inventario:entradas',
    'inventario:salidas',
    'recepcion:registrar',
    'traspasos:gestionar',
    'conteo_fisico:capturar',
    'existencias:ver',
    'catalogo:ver',
    'cadena_frio:capturar'
  ],
  medico_responsable: ['recetas:capturar', 'recetas:validar', 'existencias:ver', 'catalogo:ver', 'cadena_frio:capturar', 'carnet:registrar', 'expediente:registrar'],
  dueno: [...PERMISOS] // todo, incluidas las autorizaciones
};

const permisosPorRol = Object.fromEntries(ROLES.map(rol => [rol, new Set(MATRIZ[rol])]));

function existePermiso(permiso) {
  return PERMISOS.includes(permiso);
}

// Un cajero normal solo vende a «Público en general». Estos permisos los tiene solo si el dueño lo marcó
// como vendedor autorizado (Usuario.vendedorAutorizado).
const PERMISOS_VENDEDOR = new Set(['ventas:clientes_registrados', 'credito:vender', 'cobranza:registrar_abono']);

// «Ventas de mostrador» (Usuario.ventasMostrador): el dueño se las habilita a un médico o a almacén para que
// cobre en caja como un cajero normal (solo «Público en general» y clientes de mostrador).
const PERMISOS_MOSTRADOR = new Set(['ventas:cobrar', 'ventas:ver_propias_del_dia', 'corte:capturar_conteo', 'clientes:registrar']);
const ROLES_CON_MOSTRADOR = ['medico_responsable', 'almacen'];
const conMostrador = sujeto => typeof sujeto === 'object' && Boolean(sujeto?.ventasMostrador) && ROLES_CON_MOSTRADOR.includes(sujeto.rol);

// `sujeto`: el rol (texto) o el usuario ({ rol, vendedorAutorizado }). Con el rol solo no se aplica la restricción
// del vendedor: úsalo con el usuario siempre que se revise lo que puede hacer una persona.
function tienePermiso(sujeto, permiso) {
  const rol = typeof sujeto === 'string' ? sujeto : sujeto?.rol;
  if (!permisosPorRol[rol]?.has(permiso)) return conMostrador(sujeto) && PERMISOS_MOSTRADOR.has(permiso);
  if (typeof sujeto === 'object' && rol === 'cajero' && !sujeto.vendedorAutorizado && PERMISOS_VENDEDOR.has(permiso)) return false;
  return true;
}

// Cajero sin «vendedor autorizado»: solo clientes de mostrador (tipo público y sin crédito): «Público en general»
// y los que se registran para factura o puntos. Nada de clínicas, veterinarias ni clientes de cobranza.
function soloClientesDeMostrador(usuario) {
  return (usuario?.rol === 'cajero' || conMostrador(usuario)) && !tienePermiso(usuario, 'ventas:clientes_registrados');
}
const esClienteDeMostrador = c => c.tipo === 'publico' && !c.credito?.activo;

function permisosDe(sujeto) {
  const rol = typeof sujeto === 'string' ? sujeto : sujeto?.rol;
  const base = [...(permisosPorRol[rol] || [])];
  const extra = conMostrador(sujeto) ? [...PERMISOS_MOSTRADOR].filter(p => !base.includes(p)) : [];
  return [...base, ...extra].filter(p => tienePermiso(sujeto, p));
}

// Comprobación al cargar: la matriz solo usa permisos declarados
for (const [rol, lista] of Object.entries(MATRIZ)) {
  for (const p of lista) {
    if (!existePermiso(p)) throw new Error(`permisos.js: el rol ${rol} usa el permiso desconocido "${p}"`);
  }
}

module.exports = { ROLES, ROLES_CON_PIN, ROLES_CON_MOSTRADOR, PERMISOS, PERMISOS_VENDEDOR, PERMISOS_MOSTRADOR, MATRIZ, soloClientesDeMostrador, esClienteDeMostrador, existePermiso, tienePermiso, permisosDe };
