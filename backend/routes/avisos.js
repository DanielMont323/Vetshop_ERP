// Avisos del usuario (campanita): GET /api/avisos · POST /api/avisos/:id/leido · POST /api/avisos/leidos
const express = require('express');
const { param } = require('express-validator');
const { validar } = require('../middleware/validar');
const avisos = require('../services/avisos');

const router = express.Router();

router.get('/', async (req, res) => {
  res.json({ ok: true, ...(await avisos.mios(req.user)) });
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
