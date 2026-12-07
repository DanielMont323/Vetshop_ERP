// Registro de estética: qué se le hizo a la mascota, cómo llegó y quién la atendió.
// Global como la mascota (entra a su expediente); `sucursal` dice dónde se atendió.
const mongoose = require('mongoose');

const ESTADOS_PELO = ['bueno', 'regular', 'malo'];
const COMPORTAMIENTOS = ['tranquilo', 'nervioso', 'agresivo'];
const HALLAZGOS = ['nudos', 'pulgas', 'garrapatas', 'heridas', 'piel_irritada', 'oidos_sucios', 'unas_largas'];

const servicioSchema = new mongoose.Schema(
  {
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
    mascota: { type: mongoose.Schema.Types.ObjectId, ref: 'Mascota', required: true },
    cita: { type: mongoose.Schema.Types.ObjectId, ref: 'CitaEstetica' },
    fecha: { type: Date, required: true },
    servicios: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      validate: { validator: l => l.length > 0 && l.length <= 12, message: 'Indica de 1 a 12 servicios' }
    },
    // Cómo llegó
    estadoPelo: { type: String, enum: [...ESTADOS_PELO, ''], default: '' },
    comportamiento: { type: String, enum: [...COMPORTAMIENTOS, ''], default: '' },
    hallazgos: { type: [{ type: String, enum: HALLAZGOS }], default: [] },
    condicion: { type: String, trim: true, maxlength: 500 },
    peso: { type: Number, min: 0, validate: { validator: v => v === undefined || v === null || Number.isSafeInteger(v), message: 'Peso en gramos enteros' } },
    observaciones: { type: String, trim: true, maxlength: 1000 },
    atendio: { type: String, required: true, trim: true, maxlength: 80 },
    proximaCita: { type: mongoose.Schema.Types.ObjectId, ref: 'CitaEstetica' },
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true }
  },
  { timestamps: true }
);

servicioSchema.index({ mascota: 1, fecha: -1 });

module.exports = mongoose.model('ServicioEstetica', servicioSchema, 'serviciosEstetica');
Object.assign(module.exports, { ESTADOS_PELO, COMPORTAMIENTOS, HALLAZGOS });
