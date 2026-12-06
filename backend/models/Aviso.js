// Aviso dentro del sistema para usuarios concretos (campanita). Hoy: traspasos en camino, recibidos y cancelados.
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
    leidoPor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' }]
  },
  { timestamps: true }
);

avisoSchema.index({ destinatarios: 1, createdAt: -1 });
avisoSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

module.exports = mongoose.model('Aviso', avisoSchema, 'avisos');
