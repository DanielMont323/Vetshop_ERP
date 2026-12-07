// Agenda de estética por sucursal: cita de una mascota (día y hora, servicios). Al agendarla se programa
// un recordatorio de WhatsApp (tipo «cita», un día antes). Al atenderla se liga con su registro.
const mongoose = require('mongoose');
const { alcanceSucursal } = require('./plugins/alcanceSucursal');

const ESTADOS = ['agendada', 'atendida', 'cancelada', 'no_asistio'];

const citaSchema = new mongoose.Schema(
  {
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
    mascota: { type: mongoose.Schema.Types.ObjectId, ref: 'Mascota', required: true },
    fechaHora: { type: Date, required: true },
    servicios: { type: [{ type: String, trim: true, maxlength: 60 }], default: [] },
    notas: { type: String, trim: true, maxlength: 300 },
    estado: { type: String, enum: ESTADOS, default: 'agendada' },
    recordatorio: { type: mongoose.Schema.Types.ObjectId, ref: 'Recordatorio' },
    registro: { type: mongoose.Schema.Types.ObjectId, ref: 'ServicioEstetica' },
    creadoPor: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true }
  },
  { timestamps: true }
);

citaSchema.index({ sucursal: 1, fechaHora: 1 });
citaSchema.index({ mascota: 1, estado: 1 });
citaSchema.plugin(alcanceSucursal);

module.exports = mongoose.model('CitaEstetica', citaSchema, 'citasEstetica');
module.exports.ESTADOS = ESTADOS;
