// GET /api/fotos-productos/:id?v=… — foto del producto, PÚBLICA (sin sesión) para poder usarla en <img>.
// Son fotos de catálogo, no datos del negocio. La URL cambia (?v=) al reemplazarla, así que se cachea un año.
const express = require('express');
const productos = require('../services/productos');

const router = express.Router();

router.get('/:id', async (req, res) => {
  const { buffer, tipo } = await productos.leerFoto(req.params.id);
  res.set('Content-Type', tipo);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  // La pantalla está en otro dominio (vetshop-web): helmet bloquearía la imagen sin esto
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(buffer);
});

module.exports = router;
