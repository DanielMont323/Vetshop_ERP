// Aviso dentro del sistema para usuarios concretos (campanita): traspasos en camino, recibidos y cancelados, y
// mensajes que el dueño escribe a sus trabajadores (tipo «mensaje», con autor y fecha en que aparece).
// Se guarda a quién va (destinatarios) y quién ya lo leyó; se borran solos a los 60 días.
const mongoose = require('mongoose');

const avisoSchema = new mongoose.Schema(
  {
    tipo: { type: String, required: true }, // traspaso.enviado, traspaso.recibido, traspaso.cancelado
    titulo: { type: String, required: true },
    detalle: [{ type: String }],
    enlace: String, // pantalla donde se atiende (p. ej. /traspasos?id=…)
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal' },
    entidad: { modelo: String, id: mongoose.Schema.Types.ObjectId },
    destinatarios: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' }],
    leidoPor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' }],
    autor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' }, // solo en mensajes del dueño
    visibleDesde: Date // mensaje programado: no aparece en la campanita antes de esta fecha
  },
  { timestamps: true }
);

avisoSchema.index({ destinatarios: 1, createdAt: -1 });
avisoSchema.index({ autor: 1, createdAt: -1 }, { sparse: true });
avisoSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

module.exports = mongoose.model('Aviso', avisoSchema, 'avisos');
