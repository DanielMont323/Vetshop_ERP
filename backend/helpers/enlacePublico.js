// Enlaces PÚBLICOS (sin sesión) para mandar por WhatsApp: receta, carnet de la mascota…
// El token se firma con una llave derivada de JWT_SECRET por audiencia: no sirve como sesión
// ni para abrir otro tipo de enlace.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { noEncontrado } = require('./errores');

function llave(audiencia) {
  if (!process.env.JWT_SECRET) throw new Error('Falta la variable JWT_SECRET');
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update(audiencia).digest();
}

function firmar(audiencia, datos, dias) {
  const token = jwt.sign(datos, llave(audiencia), { algorithm: 'HS256', audience: audiencia, expiresIn: `${dias}d` });
  return { token, vence: new Date(Date.now() + dias * 86400000) };
}

// Devuelve los datos del token o lanza 404 con `mensaje` (vencido, alterado o de otra audiencia)
function verificar(audiencia, token, mensaje) {
  try {
    return jwt.verify(String(token), llave(audiencia), { algorithms: ['HS256'], audience: audiencia });
  } catch {
    throw noEncontrado(mensaje);
  }
}

module.exports = { firmar, verificar };
