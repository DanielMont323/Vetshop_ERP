// Validación del campo de autorización: en persona { usuario, pin } o a distancia { solicitud }.
const { body } = require('express-validator');

function reglasAutorizacion(campo = 'autorizacion', { opcional = false } = {}) {
  const enPersona = cadena => cadena.if(body(campo).exists()).if(body(`${campo}.solicitud`).not().exists());
  return [
    opcional ? body(campo).optional().isObject() : body(campo).isObject().withMessage('Falta la autorización del dueño'),
    body(`${campo}.solicitud`).optional().isMongoId().withMessage('Solicitud de autorización inválida'),
    enPersona(body(`${campo}.usuario`)).isString().trim().notEmpty().withMessage('Falta el usuario que autoriza'),
    enPersona(body(`${campo}.pin`)).isString().notEmpty().withMessage('Falta el PIN')
  ];
}

module.exports = { reglasAutorizacion };
