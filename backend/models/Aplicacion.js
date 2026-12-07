// Carnet de la mascota: cada vacuna o desparasitación aplicada (global, como la mascota: el carnet
// se ve en cualquier sucursal). La próxima dosis crea un recordatorio en la sucursal que la registró.
const mongoose = require('mongoose');

const TIPOS = ['vacuna', 'desparasitacion'];
const YMD = [/^\d{4}-\d{2}-\d{2}$/, 'Fecha: AAAA-MM-DD'];

const aplicacionSchema = new mongoose.Schema(
  {
    mascota: { type: mongoose.Schema.Types.ObjectId, ref: 'Mascota', required: true },
    cliente: { type: mongoose.Schema.Types.ObjectId, ref: 'Cliente', required: true },
    sucursal: { type: mongoose.Schema.Types.ObjectId, ref: 'Sucursal', required: true },
    tipo: { type: String, enum: { values: TIPOS, message: 'Tipo inválido' }, required: true },
    fecha: { type: String, required: true, match: YMD },
    producto: { type: mongoose.Schema.Types.ObjectId, ref: 'Producto' },
    nombre: { type: String, required: [true, 'Indica la vacuna o el desparasitante'], trim: true, maxlength: 120 },
    lote: { type: String, trim: true, maxlength: 40 },
    peso: { type: Number, min: 0, validate: { validator: v => v === undefined || v === null || Number.isSafeInteger(v), message: 'Peso en gramos enteros' } },
    proximaFecha: { type: String, match: YMD },
    aplicadoPor: { type: String, trim: true, maxlength: 80 }, // MVZ o clínica que la aplicó
    notas: { type: String, trim: true, maxlength: 300 },
    recordatorio: { type: mongoose.Schema.Types.ObjectId, ref: 'Recordatorio' },
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    anulada: { type: Boolean, default: false },
    motivoAnulacion: String
  },
  { timestamps: true }
);

aplicacionSchema.index({ mascota: 1, fecha: -1 });

module.exports = mongoose.model('Aplicacion', aplicacionSchema, 'aplicaciones');
module.exports.TIPOS = TIPOS;
