// Autorización a distancia (ruta operativa: autenticar + scopeSucursal).
//   POST /api/autorizaciones              { tipo, datos }  → pide autorización (X-Sucursal: donde se opera)
//   GET  /api/autorizaciones/pendientes                    → lo que el usuario puede aprobar (dueño)
//   GET  /api/autorizaciones/historial?desde&hasta&estado&pagina → registro de solicitudes (dueño)
//   GET  /api/autorizaciones/:id                           → estado (quien la pidió o el dueño)
//   POST /api/autorizaciones/:id/aprobar  { pin }          → con el PIN de la sesión del dueño
//   POST /api/autorizaciones/:id/rechazar { motivo }
//   POST /api/autorizaciones/:id/retirar                   → quien la pidió ya no la necesita
const express = require('express');
const { body, param, query } = require('express-validator');
const RE_YMD = /^\d{4}-\d{2}-\d{2}$/;
const { validar } = require('../middleware/validar');
const { requirePermiso } = require('../middleware/permisos');
const solicitudes = require('../services/solicitudesAutorizacion');

const router = express.Router();
const id = param('id').isMongoId().withMessage('Solicitud inválida');
// Quien responde: el dueño (tiene todas las autorizaciones; la de cancelación basta para entrar)
const responde = requirePermiso('autorizar:cancelacion');

router.post(
  '/',
  validar([
    body('tipo').isIn(Object.keys(solicitudes.TIPOS)).withMessage('Tipo de autorización inválido'),
    body('datos').isObject().withMessage('Faltan los datos de la operación')
  ]),
  async (req, res) => {
    // `datos` va completo (matchedData solo deja el objeto si no se validan sus campos uno por uno)
    res.status(201).json({ ok: true, datos: await solicitudes.crear(req.alcance, req.user, { tipo: req.datos.tipo, datos: req.body.datos }) });
  }
);

router.get('/pendientes', responde, async (req, res) => {
  res.json({ ok: true, datos: await solicitudes.pendientes(req.alcance, req.user) });
});

router.get(
  '/historial',
  responde,
  validar([
    query('desde').optional().matches(RE_YMD).withMessage('Fecha inválida'),
    query('hasta').optional().matches(RE_YMD).withMessage('Fecha inválida'),
    query('estado').optional().isIn(solicitudes.ESTADOS_HISTORIAL).withMessage('Estado inválido'),
    query('pagina').optional().isInt({ min: 1 }).toInt(),
    query('limite').optional().isInt({ min: 1, max: 200 }).toInt()
  ]),
  async (req, res) => {
    res.json({ ok: true, ...(await solicitudes.historial(req.alcance, req.datos)) });
  }
);

router.get('/:id', validar([id]), async (req, res) => {
  res.json({ ok: true, datos: await solicitudes.obtener(req.user, req.datos.id) });
});

router.post(
  '/:id/aprobar',
  responde,
  validar([id, body('pin').isString().notEmpty().withMessage('Escribe tu PIN')]),
  async (req, res) => {
    res.json({ ok: true, datos: await solicitudes.aprobar(req.user, req.datos.id, { pin: req.datos.pin }) });
  }
);

router.post(
  '/:id/rechazar',
  responde,
  validar([id, body('motivo').optional().isString().trim().isLength({ max: 200 })]),
  async (req, res) => {
    res.json({ ok: true, datos: await solicitudes.rechazar(req.user, req.datos.id, { motivo: req.datos.motivo }) });
  }
);

router.post('/:id/retirar', validar([id]), async (req, res) => {
  res.json({ ok: true, datos: await solicitudes.retirar(req.user, req.datos.id) });
});

module.exports = router;
