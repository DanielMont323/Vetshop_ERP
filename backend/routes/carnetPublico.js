// Carnet compartido: página PÚBLICA (sin sesión). El token firmado vence a los 30 días.
const express = require('express');
const { param } = require('express-validator');
const { validar } = require('../middleware/validar');
const carnet = require('../services/carnet');

const router = express.Router();

router.get('/:token', validar([param('token').isJWT().withMessage('Enlace inválido')]), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, datos: await carnet.verPublico(req.datos.token) });
});

module.exports = router;
