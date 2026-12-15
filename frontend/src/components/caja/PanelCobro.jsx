import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { centavosATexto, formatearDinero, pesosACentavos } from '../../utils/formato';
import { puntosPorCompra } from '../../utils/caja';
import PedirADistancia from '../autorizacion/PedirADistancia';

const campo = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-right text-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500';

// Captura de pagos (mixtos). El cambio solo sale del efectivo. F8 o Enter cobra (F12 la reserva el navegador para sus herramientas y F9 el lector de Edge); Esc cierra.
// Si el cliente tiene crédito, aparece «A crédito» (lo que queda a su cuenta). Si el servidor responde que
// rebasa el límite o tiene vencido (creditoPendiente), se pide el PIN del dueño y se vuelve a cobrar.
// Con `lealtad` ({ puntos, valorPunto }) aparece «Puntos»: lo que se paga con el saldo de puntos del cliente.
// datosVenta(pagos): la venta tal como se mandará (para pedir la autorización a distancia con los mismos datos)
export default function PanelCobro({ total, cliente, pideAutorizacion, creditoPendiente, cobrando, alCobrar, alCerrar, datosVenta, lealtad = null }) {
  const conCredito = Boolean(cliente?.credito?.activo);
  const [efectivo, setEfectivo] = useState(centavosATexto(total));
  const [tarjeta, setTarjeta] = useState('');
  const [refTarjeta, setRefTarjeta] = useState('');
  const [transferencia, setTransferencia] = useState('');
  const [refTransferencia, setRefTransferencia] = useState('');
  const [credito, setCredito] = useState('');
  const [puntos, setPuntos] = useState('');
  const disponiblePuntos = lealtad ? lealtad.puntos * lealtad.valorPunto : 0;
  const [autorizador, setAutorizador] = useState('');
  const [pin, setPin] = useState('');
  const [autorizadorCredito, setAutorizadorCredito] = useState('');
  const [pinCredito, setPinCredito] = useState('');
  const primero = useRef(null);

  useEffect(() => {
    primero.current?.select();
  }, []);

  const montos = {
    efectivo: pesosACentavos(efectivo) ?? 0,
    tarjeta: pesosACentavos(tarjeta) ?? 0,
    transferencia: pesosACentavos(transferencia) ?? 0,
    credito: conCredito ? pesosACentavos(credito) ?? 0 : 0,
    puntos: lealtad ? pesosACentavos(puntos) ?? 0 : 0
  };
  const invalido = Object.values(montos).some(Number.isNaN);
  const otros = montos.tarjeta + montos.transferencia + montos.credito + montos.puntos;
  const pagado = montos.efectivo + otros;
  const falta = Math.max(0, total - pagado);
  const cambio = Math.max(0, pagado - total);
  let error = null;
  if (invalido) error = 'Usa pesos con máximo 2 decimales';
  else if (falta > 0) error = `Faltan ${formatearDinero(falta)}`;
  else if (otros > total) error = 'Tarjeta, transferencia, crédito y puntos no pueden exceder el total';
  else if (montos.puntos > disponiblePuntos) error = `El cliente solo tiene ${formatearDinero(disponiblePuntos)} en puntos`;
  const errorSinPin = error;
  const creditoConPin = Boolean(creditoPendiente && montos.credito > 0);
  if (error) { /* ya hay error */ } else if (pideAutorizacion && (!autorizador.trim() || !pin)) error = 'El descuento necesita usuario y PIN del dueño';
  else if (creditoPendiente && montos.credito > 0 && (!autorizadorCredito.trim() || !pinCredito)) error = 'El crédito necesita usuario y PIN del dueño';

  const armarPagos = () => [
      montos.efectivo > 0 && { metodo: 'efectivo', monto: montos.efectivo },
      montos.tarjeta > 0 && { metodo: 'tarjeta', monto: montos.tarjeta, referencia: refTarjeta.trim() || undefined },
      montos.transferencia > 0 && { metodo: 'transferencia', monto: montos.transferencia, referencia: refTransferencia.trim() || undefined },
      montos.credito > 0 && { metodo: 'credito', monto: montos.credito },
      montos.puntos > 0 && { metodo: 'puntos', monto: montos.puntos }
    ].filter(Boolean);

  // A distancia: una sola solicitud cubre el descuento y el crédito
  const cobrarAutorizado = autorizacion => {
    if (errorSinPin || cobrando) return;
    return alCobrar(armarPagos(), pideAutorizacion ? autorizacion : undefined, creditoConPin ? autorizacion : undefined);
  };

  const cobrar = () => {
    if (error || cobrando) return;
    const pagos = armarPagos();
    alCobrar(
      pagos,
      pideAutorizacion ? { usuario: autorizador.trim(), pin } : undefined,
      creditoPendiente && montos.credito > 0 ? { usuario: autorizadorCredito.trim(), pin: pinCredito } : undefined
    );
  };

  const teclas = e => {
    if (e.key === 'F8' || (e.key === 'Enter' && e.target.tagName === 'INPUT')) {
      e.preventDefault();
      cobrar();
    } else if (e.key === 'Escape') {
      alCerrar();
    }
  };

  // "Exacto": el método elegido cubre lo que falta
  const exacto = (setter, actual) => {
    const deseado = (pesosACentavos(actual) || 0) + falta;
    setter(centavosATexto(setter === setPuntos ? Math.min(deseado, disponiblePuntos) : deseado));
  };
  const todoACredito = () => {
    setEfectivo('');
    setTarjeta('');
    setTransferencia('');
    setCredito(centavosATexto(total));
  };

  const filas = [
    ['Efectivo', efectivo, setEfectivo, null, null, primero],
    ['Tarjeta', tarjeta, setTarjeta, refTarjeta, setRefTarjeta],
    ['Transferencia', transferencia, setTransferencia, refTransferencia, setRefTransferencia],
    conCredito && ['A crédito', credito, setCredito],
    lealtad && disponiblePuntos > 0 && ['Puntos', puntos, setPuntos]
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 bg-slate-900/40 grid place-items-center p-2 sm:p-4 z-20" role="dialog" aria-modal="true" onKeyDown={teclas}>
      <div className="bg-white rounded-xl shadow-lg w-full max-w-lg max-h-[92dvh] overflow-y-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Cobrar</h2>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="text-slate-500 hover:text-slate-800"><X /></button>
        </div>
        <p className="text-center text-4xl font-bold tabular-nums">{formatearDinero(total)}</p>
        {conCredito && (
          <div className="flex items-center justify-between rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">
            <span>{cliente.nombre} tiene crédito a {cliente.credito.dias} días</span>
            <button type="button" onClick={todoACredito} className="rounded border border-sky-300 bg-white px-2 py-1 text-xs font-medium">Todo a crédito</button>
          </div>
        )}

        {lealtad && disponiblePuntos > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{cliente.nombre} tiene {lealtad.puntos} puntos = {formatearDinero(disponiblePuntos)} para pagar</p>
        )}
        {lealtad?.config && (
          <p className="text-sm text-amber-800">⭐ Con esta compra gana <strong>{puntosPorCompra(total - (Number.isNaN(montos.puntos) ? 0 : montos.puntos), lealtad.config)}</strong> puntos{montos.puntos > 0 ? ' (lo pagado con puntos no suma)' : ''}</p>
        )}
        <fieldset disabled={cobrando} className="space-y-3">
          {filas.map(([texto, valor, setValor, ref, setRef, refInput]) => (
            <div key={texto} className="grid grid-cols-[7rem_1fr_auto] gap-2 items-center">
              <label htmlFor={`pago-${texto}`} className="font-medium">{texto}</label>
              <input id={`pago-${texto}`} ref={refInput} className={campo} inputMode="decimal" placeholder="$0.00" value={valor} onChange={e => setValor(e.target.value)} />
              <button type="button" onClick={() => exacto(setValor, valor)} className="rounded border border-slate-300 px-2 py-1 text-xs">Exacto</button>
              {setRef && (pesosACentavos(valor) || 0) > 0 && (
                <input className="col-start-2 rounded border border-slate-300 px-2 py-1 text-sm" placeholder={texto === 'Tarjeta' ? 'Últimos 4 dígitos / autorización' : 'Folio de la transferencia'} value={ref} onChange={e => setRef(e.target.value)} maxLength={40} />
              )}
            </div>
          ))}

          {pideAutorizacion && (
            <div className="rounded-lg bg-amber-50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <p className="sm:col-span-2 text-sm text-amber-900">La venta tiene descuento: autoriza el dueño</p>
              <input className="rounded border border-slate-300 px-2 py-1" placeholder="Usuario del dueño" aria-label="Usuario del dueño" value={autorizador} onChange={e => setAutorizador(e.target.value)} autoComplete="off" />
              <input className="rounded border border-slate-300 px-2 py-1" type="password" inputMode="numeric" placeholder="PIN" aria-label="PIN del dueño" value={pin} onChange={e => setPin(e.target.value)} autoComplete="one-time-code" data-1p-ignore data-lpignore="true" />
            </div>
          )}

          {creditoPendiente && montos.credito > 0 && (
            <div className="rounded-lg bg-amber-50 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <p className="sm:col-span-2 text-sm text-amber-900">
                {creditoPendiente.mensaje}. Saldo {formatearDinero(creditoPendiente.saldo)} · vencido {formatearDinero(creditoPendiente.vencido)} · límite {formatearDinero(creditoPendiente.limite)}
              </p>
              <input className="rounded border border-slate-300 px-2 py-1" placeholder="Usuario del dueño" aria-label="Usuario del dueño para el crédito" value={autorizadorCredito} onChange={e => setAutorizadorCredito(e.target.value)} autoComplete="off" />
              <input className="rounded border border-slate-300 px-2 py-1" type="password" inputMode="numeric" placeholder="PIN" aria-label="PIN del dueño para el crédito" value={pinCredito} onChange={e => setPinCredito(e.target.value)} autoComplete="one-time-code" data-1p-ignore data-lpignore="true" />
            </div>
          )}

          {datosVenta && (pideAutorizacion || creditoConPin) && (
            <PedirADistancia tipo="venta.cobrar" datos={() => datosVenta(armarPagos())} alAprobar={cobrarAutorizado} deshabilitado={Boolean(errorSinPin)} />
          )}
        </fieldset>

        <div className="flex items-center justify-between text-lg">
          <span>Cambio</span>
          <span className="text-2xl font-semibold tabular-nums text-emerald-700">{formatearDinero(cambio)}</span>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <button type="button" onClick={cobrar} disabled={Boolean(error) || cobrando} className="w-full rounded-lg bg-emerald-600 text-white text-lg font-semibold py-3 hover:bg-emerald-700 disabled:opacity-50">
          {cobrando ? 'Cobrando…' : 'Cobrar (F8)'}
        </button>
      </div>
    </div>
  );
}
