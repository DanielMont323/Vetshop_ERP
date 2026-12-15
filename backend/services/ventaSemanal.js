// Venta por semana: cuánto se vende de cada producto en cada una de las últimas semanas, por sucursal,
// para resurtir con más precisión.
//
//   Semanas de lunes a domingo (hora de Tepic). Se usan las N semanas completas anteriores a la actual;
//   la semana en curso se muestra aparte y no entra en el promedio.
//   promedio semanal   = vendido en las N semanas / N
//   tendencia          = (promedio de las últimas 4) vs (promedio de las 4 anteriores), en %; null sin base
//   semanas de alcance = (existencia útil + en camino) / promedio semanal
//   sugerido           = max(promedio × semanas a cubrir, mínimo) − (existencia útil + en camino), redondeado
const Producto = require('../models/Producto');
const { PUNTOS_BASE_IVA } = Producto;
const Venta = require('../models/Venta');
const Sucursal = require('../models/Sucursal');
const { deHoraLocal, diaLocal } = require('../helpers/fechas');
const { importePartida, sumar } = require('../helpers/dinero');
const { solicitudInvalida } = require('../helpers/errores');
const { redondear, existenciaPorProducto, enCamino, proveedorHabitual } = require('./sugeridos');

const DIA_MS = 86400000;
const SEMANA_MS = 7 * DIA_MS;
const SEMANAS = [4, 8, 12];

// Lunes 00:00 (Tepic) de la semana en curso
function inicioSemana(ahora = new Date()) {
  const [a, m, d] = diaLocal(ahora).split('-').map(Number);
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay(); // 0 domingo
  const lunes = new Date(Date.UTC(a, m - 1, d - ((dow + 6) % 7)));
  return deHoraLocal(lunes.getUTCFullYear(), lunes.getUTCMonth() + 1, lunes.getUTCDate());
}

// Semanas completas, de la más antigua a la más reciente, con su lunes y domingo (AAAA-MM-DD)
function semanasDe(inicioActual, n) {
  return Array.from({ length: n }, (_, i) => {
    const desde = new Date(inicioActual.getTime() - (n - i) * SEMANA_MS);
    return { desde: diaLocal(desde), hasta: diaLocal(new Date(desde.getTime() + 6 * DIA_MS)) };
  });
}

// Map("sucursal|producto" → { semanas: [cantidad por semana, 0 = la más reciente], actual })
async function vendidoPorSemana(sucursales, inicioActual, n) {
  const filas = await Venta.aggregate([
    { $match: { sucursal: { $in: sucursales }, estado: 'cobrada', fecha: { $gte: new Date(inicioActual.getTime() - n * SEMANA_MS) } } },
    { $unwind: '$partidas' },
    // -1 = semana en curso; 0 = la semana pasada; n-1 = la más antigua
    { $project: { sucursal: 1, producto: '$partidas.producto', cantidad: '$partidas.cantidad', semana: { $floor: { $divide: [{ $subtract: [inicioActual, '$fecha'] }, SEMANA_MS] } } } },
    { $group: { _id: { sucursal: '$sucursal', producto: '$producto', semana: '$semana' }, cantidad: { $sum: '$cantidad' } } }
  ]);
  const r = new Map();
  for (const f of filas) {
    const clave = `${f._id.sucursal}|${f._id.producto}`;
    if (!r.has(clave)) r.set(clave, { semanas: Array(n).fill(0), actual: 0 });
    const e = r.get(clave);
    if (f._id.semana < 0) e.actual += f.cantidad;
    else if (f._id.semana < n) e.semanas[f._id.semana] += f.cantidad;
  }
  return r;
}

const promedio = lista => (lista.length ? lista.reduce((s, x) => s + x, 0) / lista.length : 0);
const redondear2 = x => Math.round(x * 100) / 100;

function tendencia(semanasRecientePrimero) {
  if (semanasRecientePrimero.length < 8) return null;
  const reciente = promedio(semanasRecientePrimero.slice(0, 4));
  const anterior = promedio(semanasRecientePrimero.slice(4, 8));
  return anterior > 0 ? Math.round(((reciente - anterior) / anterior) * 100) : null;
}

const datosProducto = p => ({
  id: p._id, sku: p.sku, nombre: p.nombre, unidad: p.unidad, categoria: p.categoria, presentacion: p.presentacion || '', iva: p.iva, tasaIva: PUNTOS_BASE_IVA[p.iva]
});

function validar({ semanas, cobertura }) {
  if (!SEMANAS.includes(semanas)) throw solicitudInvalida(`Semanas: ${SEMANAS.join(', ')}`);
  if (cobertura !== undefined && (!Number.isSafeInteger(cobertura) || cobertura < 1 || cobertura > 12)) throw solicitudInvalida('Cubrir: de 1 a 12 semanas');
}

/**
 * Venta por semana de la sucursal activa, con lo sugerido para cubrir `cobertura` semanas.
 * @param opciones semanas (4|8|12), cobertura (semanas, 1–12), categoria, todos (incluir los que no hace falta pedir)
 */
async function porSucursal(alcance, { semanas = 8, cobertura = 2, categoria, todos = true } = {}, ahora = new Date()) {
  const sucursal = alcance.sucursalActiva;
  if (!sucursal) throw solicitudInvalida('Elige la sucursal para ver su venta por semana');
  validar({ semanas, cobertura });
  const inicioActual = inicioSemana(ahora);
  const limiteUtil = new Date(ahora.getTime() + cobertura * SEMANA_MS);
  const [sucursalDoc, productos, vendido, existencia, camino, habitual] = await Promise.all([
    Sucursal.findById(sucursal).lean(),
    Producto.find({ activo: true, categoria: categoria || { $ne: 'servicio' } }).lean(),
    vendidoPorSemana([sucursal], inicioActual, semanas),
    existenciaPorProducto([sucursal], limiteUtil, ahora),
    enCamino(sucursal),
    proveedorHabitual()
  ]);

  const filas = [];
  for (const p of productos) {
    const id = String(p._id);
    const v = vendido.get(`${sucursal}|${id}`);
    const minimo = ((p.minimos || []).find(m => String(m.sucursal) === String(sucursal)) || {}).cantidad || 0;
    if (!v && !minimo) continue; // sin ventas en el periodo ni mínimo: no aporta
    const recientePrimero = v ? v.semanas : Array(semanas).fill(0);
    const prom = promedio(recientePrimero);
    const e = existencia.get(id) || { util: 0, porCaducar: 0 };
    const transito = camino.get(id) || 0;
    const disponible = e.util + transito;
    const objetivo = Math.max(Math.ceil(prom * cobertura), minimo);
    const sugerido = objetivo > disponible ? redondear(objetivo - disponible, p.unidad) : 0;
    if (!sugerido && !todos) continue;
    const prov = habitual.get(id);
    filas.push({
      producto: datosProducto(p),
      porSemana: [...recientePrimero].reverse(), // de la más antigua a la más reciente, como `semanas`
      estaSemana: v?.actual || 0,
      total: recientePrimero.reduce((s, x) => s + x, 0),
      promedio: redondear2(prom),
      tendencia: tendencia(recientePrimero),
      existencia: e.util,
      porCaducar: e.porCaducar,
      enCamino: transito,
      minimo,
      semanasAlcance: prom > 0 ? redondear2(disponible / prom) : null,
      sugerido,
      proveedor: prov ? { id: prov.proveedor, nombre: prov.proveedorNombre } : null,
      ultimoCosto: prov?.costo ?? null,
      costoEstimado: prov && sugerido ? importePartida({ precioUnitario: prov.costo, cantidad: sugerido, unidad: p.unidad }) : 0
    });
  }
  filas.sort((a, b) => b.promedio - a.promedio || a.producto.nombre.localeCompare(b.producto.nombre, 'es'));

  return {
    sucursal: { id: sucursal, nombre: sucursalDoc?.nombre || '' },
    parametros: { semanas, cobertura, categoria: categoria || null },
    semanas: semanasDe(inicioActual, semanas),
    estaSemanaDesde: diaLocal(inicioActual),
    datos: filas,
    totales: { productos: filas.length, porPedir: filas.filter(f => f.sugerido).length, costoEstimado: sumar(filas.map(f => f.costoEstimado)) }
  };
}

/**
 * Comparativo entre tiendas: promedio semanal y existencia de cada producto en cada tienda del alcance.
 */
async function comparar(alcance, { semanas = 8, categoria } = {}, ahora = new Date()) {
  validar({ semanas });
  const filtro = { tipo: 'tienda', activa: true, ...(alcance.permitidas !== 'todas' && { _id: { $in: alcance.permitidas } }) };
  const tiendas = await Sucursal.find(filtro).sort({ nombre: 1 }).select('nombre').lean();
  const ids = tiendas.map(t => t._id);
  const inicioActual = inicioSemana(ahora);
  const [productos, vendido, existencia] = await Promise.all([
    Producto.find({ activo: true, categoria: categoria || { $ne: 'servicio' } }).lean(),
    vendidoPorSemana(ids, inicioActual, semanas),
    Promise.all(ids.map(id => existenciaPorProducto([id], ahora, ahora)))
  ]);
  const filas = [];
  for (const p of productos) {
    const id = String(p._id);
    const porTienda = tiendas.map((t, i) => {
      const v = vendido.get(`${t._id}|${id}`);
      const e = existencia[i].get(id) || { util: 0, porCaducar: 0 };
      return { promedio: redondear2(v ? promedio(v.semanas) : 0), estaSemana: v?.actual || 0, existencia: e.util + e.porCaducar };
    });
    const total = redondear2(porTienda.reduce((s, x) => s + x.promedio, 0));
    if (!total && !porTienda.some(x => x.estaSemana)) continue;
    filas.push({ producto: datosProducto(p), porTienda, promedioTotal: total });
  }
  filas.sort((a, b) => b.promedioTotal - a.promedioTotal || a.producto.nombre.localeCompare(b.producto.nombre, 'es'));
  return {
    parametros: { semanas, categoria: categoria || null },
    semanas: semanasDe(inicioActual, semanas),
    tiendas: tiendas.map(t => ({ id: t._id, nombre: t.nombre })),
    datos: filas
  };
}

module.exports = { porSucursal, comparar, inicioSemana, SEMANAS };
