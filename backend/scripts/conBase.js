// Corre un script del backend contra OTRA base del mismo clúster, sin tocar el .env:
// toma MONGODB_URI del .env y solo cambia el nombre de la base.
//
// PowerShell:
//   node scripts/conBase.js vetshop scripts/prepararBD.js
//   $env:DUENO_PASSWORD = "una-contraseña-larga"; node scripts/conBase.js vetshop scripts/crearDueno.js --usuario carlos --nombre "Carlos"
const path = require('path');
require('dotenv').config({ quiet: true });

const [base, script, ...resto] = process.argv.slice(2);
if (!base || !script) {
  console.error('Uso: node scripts/conBase.js <base> <script.js> [argumentos]');
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,60}$/.test(base)) {
  console.error('Nombre de base inválido');
  process.exit(1);
}
process.env.MONGODB_URI = String(process.env.MONGODB_URI || '').replace(/(mongodb(\+srv)?:\/\/[^/]+\/)[^?]*/, `$1${base}`);
process.argv = [process.argv[0], path.resolve(script), ...resto];
console.log(`Base: ${base}`);
require(path.resolve(script));
