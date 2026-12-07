// Estética (ruta operativa): agenda de citas por sucursal y registro de servicios. Permiso: estetica:registrar.
const express = require('express');
const { body, param, query } = require('express-validator');
const { validar } = require('../middleware/validar');
const { requirePermiso } = require('../middleware/permisos');
const estetica = require('../services/estetica');
const { ESTADOS_PELO, COMPORTAMIENTOS, HALLAZGOS } = require('../models/ServicioEstetica');

const router = express.Router();
router.use(requirePermiso('estetica:registrar'));
const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;
const RE_FECHA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const servicios = (campo, opcional = false) => [
  (opcional ? body(campo).optional() : body(campo)).isArray({ min: opcional ? 0 : 1, max: 12 }).withMessage('Indica de 1 a 12 servicios'),
  body(`${campo}.*`).isString().trim().isLength({ min: 1, max: 60 })
];

router.get('/citas', validar([query('desde').matches(RE_YMD).withMessage('desde: AAAA-MM-DD'), query('hasta').optional().matches(RE_YMD)]), async (req, res) => {
  res.json({ ok: true, datos: await estetica.agenda(req.alcance, req.datos) });
});

router.post(
  '/citas',
  validar([
    body('mascota').isMongoId().withMessage('Mascota inválida'),
    body('fechaHora').matches(RE_FECHA_HORA).withMessage('Fecha y hora: AAAA-MM-DDTHH:mm'),
    ...servicios('servicios', true),
    body('notas').optional({ values: 'falsy' }).isString().trim().isLength({ max: 300 })
  ]),
  async (req, res) => {
    res.status(201).json({ ok: true, datos: await estetica.crearCita(req.alcance, req.user, req.datos) });
  }
);

router.patch(
  '/citas/:id',
  validar([
    param('id').isMongoId(),
    body('fechaHora').optional().matches(RE_FECHA_HORA).withMessage('Fecha y hora: AAAA-MM-DDTHH:mm'),
    ...servicios('servicios', true),
    body('notas').optional().isString().trim().isLength({ max: 300 }),
    body('estado').optional().isIn(['cancelada', 'no_asistio']).withMessage('Estado: cancelada o no_asistio')
  ]),
  async (req, res) => {
    const { id, ...cambios } = req.datos;
    res.json({ ok: true, datos: await estetica.actualizarCita(req.alcance, req.user, id, cambios) });
  }
);

router.post(
  '/servicios',
  validar([
    body('mascota').isMongoId().withMessage('Mascota inválida'),
    body('cita').optional({ values: 'falsy' }).isMongoId(),
    ...servicios('servicios'),
    body('estadoPelo').optional().isIn([...ESTADOS_PELO, '']),
    body('comportamiento').optional().isIn([...COMPORTAMIENTOS, '']),
    body('hallazgos').optional().isArray({ max: HALLAZGOS.length }),
    body('hallazgos.*').isIn(HALLAZGOS),
    body('condicion').optional({ values: 'falsy' }).isString().trim().isLength({ max: 500 }),
    body('peso').optional({ values: 'null' }).custom(v => Number.isSafeInteger(v) && v > 0 && v <= 200000).withMessage('Peso: gramos enteros'),
    body('observaciones').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }),
    body('atendio').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }),
    body('proximaCita').optional({ values: 'null' }).isObject(),
    body('proximaCita.fechaHora').if(body('proximaCita').exists({ values: 'null' })).matches(RE_FECHA_HORA).withMessage('Próxima cita: AAAA-MM-DDTHH:mm'),
    ...servicios('proximaCita.servicios', true)
  ]),
  async (req, res) => {
    res.status(201).json({ ok: true, datos: await estetica.registrar(req.alcance, req.user, req.datos) });
  }
);

router.get('/servicios/mascota/:id', validar([param('id').isMongoId()]), async (req, res) => {
  res.json({ ok: true, datos: await estetica.historial(req.datos.id) });
});

module.exports = router;
