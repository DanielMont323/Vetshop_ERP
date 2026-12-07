// Expediente clínico de la mascota (ruta operativa: la visita queda en la sucursal activa).
// Permiso: expediente:registrar (caja, médico, dueño).
const express = require('express');
const { body, param } = require('express-validator');
const { validar } = require('../middleware/validar');
const { requirePermiso } = require('../middleware/permisos');
const expediente = require('../services/expediente');
const { MOTIVOS } = require('../models/Visita');

const router = express.Router();
router.use(requirePermiso('expediente:registrar'));
const texto = (campo, max) => body(campo).optional({ values: 'falsy' }).isString().trim().isLength({ max });

router.get('/mascota/:id', validar([param('id').isMongoId()]), async (req, res) => {
  res.json({ ok: true, datos: await expediente.obtener(req.datos.id) });
});

router.post(
  '/visitas',
  validar([
    body('mascota').isMongoId().withMessage('Mascota inválida'),
    body('motivo').isIn(MOTIVOS).withMessage(`Motivo: ${MOTIVOS.join(', ')}`),
    body('fecha').optional({ values: 'falsy' }).isISO8601().withMessage('Fecha inválida'),
    texto('condicion', 500),
    body('peso').optional({ values: 'null' }).custom(v => Number.isSafeInteger(v) && v > 0 && v <= 200000).withMessage('Peso: gramos enteros'),
    texto('observaciones', 1000),
    texto('indicaciones', 1000),
    body('fechaProbableParto').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Fecha probable de parto: AAAA-MM-DD'),
    texto('atendio', 80)
  ]),
  async (req, res) => {
    res.status(201).json({ ok: true, datos: await expediente.registrarVisita(req.alcance, req.user, req.datos) });
  }
);

router.post(
  '/visitas/:id/anular',
  validar([param('id').isMongoId(), body('motivo').isString().trim().isLength({ min: 3, max: 300 }).withMessage('Indica el motivo')]),
  async (req, res) => {
    res.json({ ok: true, datos: await expediente.anularVisita(req.user, req.datos.id, req.datos.motivo) });
  }
);

module.exports = router;
