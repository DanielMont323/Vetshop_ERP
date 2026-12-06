// Importe con letra para pagarés y documentos: 358410 → «TRES MIL QUINIENTOS OCHENTA Y CUATRO PESOS 10/100 M.N.»
const UNIDADES = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE',
  'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO',
  'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'];
const DECENAS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
const CENTENAS = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

// 0–999 (sin «cero»)
function centenas(n) {
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  let texto = CENTENAS[c];
  if (resto) {
    const d = resto < 30 ? UNIDADES[resto] : `${DECENAS[Math.floor(resto / 10)]}${resto % 10 ? ` Y ${UNIDADES[resto % 10]}` : ''}`;
    texto = texto ? `${texto} ${d}` : d;
  }
  return texto;
}

function enteroALetra(n) {
  if (n === 0) return 'CERO';
  const millones = Math.floor(n / 1e6);
  const miles = Math.floor((n % 1e6) / 1000);
  const resto = n % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? 'UN MILLÓN' : `${enteroALetra(millones)} MILLONES`);
  if (miles) partes.push(miles === 1 ? 'MIL' : `${centenas(miles)} MIL`);
  if (resto) partes.push(centenas(resto));
  return partes.join(' ');
}

function importeConLetra(centavos) {
  if (!Number.isSafeInteger(centavos) || centavos < 0) throw new Error(`importeConLetra: centavos inválidos ${centavos}`);
  const pesos = Math.floor(centavos / 100);
  const cent = String(centavos % 100).padStart(2, '0');
  const letra = enteroALetra(pesos);
  // «UN MILLÓN DE PESOS», «DOS MILLONES DE PESOS»
  const de = pesos >= 1e6 && pesos % 1e6 === 0 ? ' DE' : '';
  return `${letra}${de} ${pesos === 1 ? 'PESO' : 'PESOS'} ${cent}/100 M.N.`;
}

module.exports = { importeConLetra };
