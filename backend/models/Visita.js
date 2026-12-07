// Expediente clínico: cada visita de la mascota (cómo llegó, a qué vino, peso, qué se le indicó, quién atendió).
// Global como la mascota: el expediente se ve en cualquier sucursal.
const mongoose = require('mongoose');

const MOTIVOS = ['revision', 'vacuna', 'desparasitacion', 'gestacion', 'estetica', 'urgencia', 'otro'];

const visitaSchema = new mongoose.Schema(
  {
    mascota: { type: mongoose.Schema.Types.ObjectId, ref: 'Mascota', required: true },
    cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    fecha: { type: Date, required: true },
    motivo: { type: String, enum: { values: MOTIVOS, message: 'Motivo inválido' }, required: true },
    condicion: { type: String, trim: true, maxlength: 500 }, // cómo llegó
    peso: { type: Number, min: 0, validate: { validator: v => v === undefined || v === null || Number.isSafeInteger(v), message: 'Peso en gramos enteros' } },
    observaciones: { type: String, trim: true, maxlength: 1000 },
    indicaciones: { type: String, trim: true, maxlength: 1000 },
    fechaProbableParto: { type: String, match: [/^\d{4}-\d{2}-\d{2}$/, 'Fecha probable de parto: AAAA-MM-DD'] }, // gestación
    atendio: { type: String, required: true, trim: true, maxlength: 80 },
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    anulada: { type: Boolean, default: false },
    motivoAnulacion: String
  },
  { timestamps: true }
);

visitaSchema.index({ mascota: 1, fecha: -1 });

module.exports = mongoose.model('Visita', visitaSchema, 'visitas');
module.exports.MOTIVOS = MOTIVOS;
