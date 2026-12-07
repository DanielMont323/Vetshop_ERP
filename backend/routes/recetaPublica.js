// Receta compartida: página PÚBLICA (sin sesión). El token firmado vence a los 7 días.
const express = require('express');
const { param } = require('express-validator');
const { validar } = require('../middleware/validar');
const recetaPublica = require('../services/recetaPublica');

const router = express.Router();
const token = param('token').isJWT().withMessage('Enlace inválido');

router.get('/:token', validar([token]), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, datos: await recetaPublica.ver(req.datos.token) });
});

router.get('/:token/archivo', validar([token]), async (req, res) => {
  const { buffer, tipo, nombre } = await recetaPublica.archivo(req.datos.token);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Type', tipo);
  res.set('Content-Disposition', `inline; filename="${encodeURIComponent(nombre)}"`);
  res.send(buffer);
});

module.exports = router;
