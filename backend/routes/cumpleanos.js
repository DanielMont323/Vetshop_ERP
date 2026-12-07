// Cumpleaños de clientes y mascotas para felicitarlos por WhatsApp (caja y dueño: clientes:registrar)
const express = require('express');
const { query } = require('express-validator');
const { validar } = require('../middleware/validar');
const { requirePermiso } = require('../middleware/permisos');
const cumpleanos = require('../services/cumpleanos');

const router = express.Router();

router.get('/', requirePermiso('clientes:registrar'), validar([query('rango').optional().isIn(cumpleanos.RANGOS).withMessage('Rango: hoy, semana o mes')]), async (req, res) => {
  res.json({ ok: true, datos: await cumpleanos.listar(req.datos) });
});

module.exports = router;
