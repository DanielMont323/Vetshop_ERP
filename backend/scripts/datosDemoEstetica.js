// Datos de DEMOSTRACIÓN de estética (todo «(prueba)»): servicios para cobrar en caja (sin inventario), con precio
// de público, y una cita para mañana de Rocky en Centro. Idempotente: si ya existe el primer servicio, no hace nada.
// Para una base demo ya cargada: npm run demo-estetica (usa MONGODB_URI del .env; debe apuntar a la base demo).
const Producto = require('../models/Producto');
const Sucursal = require('../models/Sucursal');
const Usuario = require('../models/Usuario');
const Mascota = require('../models/Mascota');
const precios = require('../services/precios');
const estetica = require('../services/estetica');
const { sumarDias } = require('../services/recordatorios');
const { diaLocal } = require('../helpers/fechas');

const SERVICIOS = [
  ['EST-BANO-CH', 'Baño perro chico (prueba)', 18000],
  ['EST-BANO-MD', 'Baño perro mediano (prueba)', 25000],
  ['EST-BANO-GD', 'Baño perro grande (prueba)', 35000],
  ['EST-CORTE', 'Corte de pelo (prueba)', 30000],
  ['EST-UNAS', 'Corte de uñas (prueba)', 8000]
];

async function sembrarEstetica() {
  if (await Producto.exists({ sku: SERVICIOS[0][0] })) return false;
  const dueno = await Usuario.findOne({ usuario: 'dueno.demo' });
  const cajero = await Usuario.findOne({ usuario: 'cajero.centro' });
  for (const [sku, nombre, precio] of SERVICIOS) {
    const p = await Producto.create({ sku, nombre, categoria: 'servicio', unidad: 'pieza', iva: 'tasa_16' });
    await precios.fijarPrecio({ clave: 'publico', productoId: p._id, precio }, dueno);
  }
  const centro = await Sucursal.findOne({ nombre: 'Centro (prueba)' });
  const rocky = await Mascota.findOne({ nombre: 'Rocky' });
  if (centro && rocky && cajero) {
    await estetica.crearCita({ sucursalActiva: centro._id, permitidas: 'todas', esDueno: true }, cajero, {
      mascota: rocky._id, fechaHora: `${sumarDias(diaLocal(), 1)}T11:00`, servicios: ['Baño', 'Corte de uñas'], notas: 'Cita de ejemplo (prueba)'
    });
  }
  return true;
}

module.exports = { sembrarEstetica, SERVICIOS };
