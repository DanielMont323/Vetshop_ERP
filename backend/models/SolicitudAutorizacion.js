// Solicitud de autorización a distancia: el cajero (o almacén) pide el PIN del dueño sin que esté presente.
// El dueño la ve en su celular, la aprueba con SU PIN (nunca sale de su sesión) o la rechaza.
// Una aprobación sirve para UNA operación concreta (huella), una vez por permiso y por poco tiempo.
const mongoose = require('mongoose');

const ESTADOS = ['pendiente', 'aprobada', 'rechazada', 'retirada', 'usada'];

const solicitudSchema = new mongoose.Schema(
  {
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    solicitante: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    solicitanteNombre: { type: String, required: true },
    tipo: { type: String, required: true }, // venta.cancelar, venta.cobrar, ajuste…
    permisos: [{ type: String, required: true }], // los que puede cubrir (venta.cobrar: descuento y crédito)
    huella: { type: String, required: true }, // datos clave de la operación (ver services/solicitudesAutorizacion)
    titulo: { type: String, required: true },
    detalle: [{ type: String }], // renglones que lee el dueño, armados en el servidor (no por el cajero)
    estado: { type: String, enum: ESTADOS, default: 'pendiente' },
    vence: { type: Date, required: true }, // pendiente: para responder; aprobada: para usarla
    resueltaPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' },
    resueltaPorNombre: String,
    resueltaEn: Date,
    motivoRechazo: String,
    consumidos: [{ type: String }], // permisos ya usados (cada uno una sola vez)
    usadaEn: Date
  },
  { timestamps: true }
);

solicitudSchema.index({ estado: 1, sucursal: 1, createdAt: -1 });
solicitudSchema.index({ solicitante: 1, estado: 1 });

module.exports = mongoose.model('SolicitudAutorizacion', solicitudSchema, 'solicitudes_autorizacion');
module.exports.ESTADOS = ESTADOS;
