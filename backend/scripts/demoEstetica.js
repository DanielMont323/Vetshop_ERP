// Agrega los servicios y una cita de estética de demostración a una base demo ya cargada (sin borrar nada).
// Se niega si la base no es la demo (sin «Centro (prueba)»).
//
// PowerShell:  npm run demo-estetica      (usa MONGODB_URI del .env; debe apuntar a la base demo)
require('dotenv').config({ quiet: true });
const { conectar, desconectar } = require('../config/database');
const Sucursal = require('../models/Sucursal');
const { sembrarEstetica } = require('./datosDemoEstetica');

async function main() {
  await conectar();
  if (!(await Sucursal.exists({ nombre: 'Centro (prueba)' }))) throw new Error('Esta base no tiene los datos de demostración: no se toca');
  console.log((await sembrarEstetica()) ? 'Servicios y cita de estética de demostración cargados.' : 'Ya estaban cargados: no se hizo nada.');
}

main()
  .catch(error => {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => desconectar().catch(() => {}));
