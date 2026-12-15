// Avisos del usuario (campanita): GET /api/avisos · POST /api/avisos/:id/leido · POST /api/avisos/leidos
// Mensajes del dueño (avisos:enviar): GET/POST /api/avisos/mensajes · DELETE /api/avisos/mensajes/:id
const express = require('express');
const { body, param } = require('express-validator');
const { requirePermiso } = require('../middleware/permisos');
const { ROLES } = require('../config/permisos');
const { validar } = require('../middleware/validar');
const avisos = require('../services/avisos');

const router = express.Router();

router.get('/', async (req, res) => {
  res.json({ ok: true, ...(await avisos.mios(req.user)) });
});

router.get('/mensajes', requirePermiso('avisos:enviar'), async (req, res) => {
  res.json({ ok: true, datos: await avisos.enviados(req.user) });
});

router.post(
  '/mensajes',
  requirePermiso('avisos:enviar'),
  validar([
    body('titulo').isString().trim().isLength({ min: 1, max: 120 }).withMessage('Escribe el aviso (máx. 120 caracteres)'),
    body('texto').optional({ values: 'falsy' }).isString().trim().isLength({ max: 1000 }).withMessage('Detalle: máx. 1000 caracteres'),
    body('usuarios').optional().isArray({ max: 100 }),
    body('usuarios.*').isMongoId().withMessage('Usuario inválido'),
    body('sucursal').optional({ values: 'falsy' }).isMongoId().withMessage('Sucursal inválida'),
    body('roles').optional().isArray({ max: ROLES.length }),
    body('roles.*').isIn(ROLES).withMessage('Rol inválido'),
    body('fecha').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Fecha: AAAA-MM-DD')
  ]),
  async (req, res) => {
    res.status(201).json({ ok: true, datos: await avisos.enviarMensaje(req.user, req.datos) });
  }
);

router.delete('/mensajes/:id', requirePermiso('avisos:enviar'), validar([param('id').isMongoId().withMessage('Aviso inválido')]), async (req, res) => {
  await avisos.borrarMensaje(req.user, req.datos.id);
  res.json({ ok: true });
});

router.post('/leidos', async (req, res) => {
  await avisos.marcarTodos(req.user);
  res.json({ ok: true });
});

router.post('/:id/leido', validar([param('id').isMongoId().withMessage('Aviso inválido')]), async (req, res) => {
  await avisos.marcarLeido(req.user, req.datos.id);
  res.json({ ok: true });
});

module.exports = router;
