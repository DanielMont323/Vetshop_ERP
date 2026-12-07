// Carnet digital de la mascota (ruta operativa: autenticar + scopeSucursal, porque la próxima
// dosis crea el recordatorio en la sucursal activa). Permiso: carnet:registrar (caja, médico, dueño).
const express = require('express');
const { body, param } = require('express-validator');
const { validar } = require('../middleware/validar');
const { requirePermiso } = require('../middleware/permisos');
const carnet = require('../services/carnet');
const { TIPOS } = require('../models/Aplicacion');

const router = express.Router();
router.use(requirePermiso('carnet:registrar'));
const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;
const opcional = (campo, max) => body(campo).optional({ values: 'falsy' }).isString().trim().isLength({ max });

router.get('/mascota/:id', validar([param('id').isMongoId()]), async (req, res) => {
  res.json({ ok: true, datos: await carnet.obtener(req.datos.id) });
});

router.post(
  '/',
  validar([
    body('mascota').isMongoId().withMessage('Mascota inválida'),
    body('tipo').isIn(TIPOS).withMessage('Tipo: vacuna o desparasitación'),
    body('fecha').matches(RE_YMD).withMessage('Fecha: AAAA-MM-DD'),
    body('producto').optional({ values: 'falsy' }).isMongoId().withMessage('Producto inválido'),
    opcional('nombre', 120),
    opcional('lote', 40),
    body('peso').optional({ values: 'null' }).custom(v => Number.isSafeInteger(v) && v > 0 && v <= 200000).withMessage('Peso: gramos enteros'),
    body('proximaFecha').optional({ values: 'falsy' }).matches(RE_YMD).withMessage('Próxima dosis: AAAA-MM-DD'),
    opcional('aplicadoPor', 80),
    opcional('notas', 300)
  ]),
  async (req, res) => {
    res.status(201).json({ ok: true, datos: await carnet.registrar(req.alcance, req.user, req.datos) });
  }
);

router.post(
  '/:id/anular',
  validar([param('id').isMongoId(), body('motivo').isString().trim().isLength({ min: 3, max: 300 }).withMessage('Indica el motivo')]),
  async (req, res) => {
    res.json({ ok: true, datos: await carnet.anular(req.user, req.datos.id, req.datos.motivo) });
  }
);

// Enlace público para mandar el carnet por WhatsApp (vence en 30 días)
router.post('/mascota/:id/enlace', validar([param('id').isMongoId()]), async (req, res) => {
  res.json({ ok: true, datos: await carnet.crearEnlace(req.user, req.datos.id) });
});

module.exports = router;
