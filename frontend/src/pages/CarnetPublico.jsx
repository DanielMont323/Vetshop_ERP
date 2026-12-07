import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PawPrint, Printer } from 'lucide-react';
import { carnetPublicoAPI, mensajeDeError } from '../services/api';
import { formatearFecha } from '../utils/formato';
import { describirMascota } from '../components/mascotas/ListaMascotas';

const dia = ymd => (ymd ? formatearFecha(`${ymd}T12:00:00Z`) : '—');
const SECCIONES = [['vacuna', 'Vacunas'], ['desparasitacion', 'Desparasitaciones']];

// Página PÚBLICA: el propietario ve el carnet de su mascota (el enlace vence a los 30 días).
export default function CarnetPublico() {
  const { token } = useParams();
  const [carnet, setCarnet] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    carnetPublicoAPI.ver(token)
      .then(r => setCarnet(r.data.datos))
      .catch(e => setError(mensajeDeError(e, 'No se pudo abrir el carnet. Intenta más tarde.')));
  }, [token]);

  return (
    <main className="min-h-dvh bg-slate-50 p-3 sm:p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl rounded-xl bg-white shadow p-4 sm:p-6 space-y-4 print:shadow-none">
        <header className="flex items-center gap-2 text-emerald-700"><PawPrint /> <span className="text-lg font-semibold">Huellitas Vetshop</span></header>
        {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        {!error && !carnet && <p className="text-slate-500">Cargando carnet…</p>}
        {carnet && (
          <>
            <div>
              <h1 className="text-xl font-semibold">Carnet de {carnet.mascota.nombre}</h1>
              <p className="text-sm text-slate-600">{describirMascota(carnet.mascota)}</p>
              {carnet.propietario && <p className="text-sm text-slate-500">Propietario: {carnet.propietario}</p>}
            </div>
            {SECCIONES.map(([tipo, titulo]) => {
              const lista = carnet.aplicaciones.filter(a => a.tipo === tipo);
              return (
                <section key={tipo} className="space-y-1">
                  <h2 className="font-semibold">{titulo}</h2>
                  {lista.length === 0 ? <p className="text-sm text-slate-500">Sin registros.</p> : (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
                      {lista.map((a, i) => (
                        <li key={i} className="p-3 grid grid-cols-[6.5rem_1fr] gap-x-3">
                          <span className="text-slate-500">{dia(a.fecha)}</span>
                          <div>
                            <p className="font-medium">{a.nombre}</p>
                            <p className="text-xs text-slate-500">{[a.lote && `Lote ${a.lote}`, a.peso && `${(a.peso / 1000).toLocaleString('es-MX')} kg`, a.aplicadoPor].filter(Boolean).join(' · ')}</p>
                            {a.proximaFecha && <p className="text-xs text-emerald-700">Próxima: {dia(a.proximaFecha)}</p>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
            <button type="button" onClick={() => window.print()} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 print:hidden"><Printer size={16} /> Imprimir o guardar PDF</button>
            <p className="text-xs text-slate-500">Este enlace es válido hasta el {formatearFecha(carnet.vence)}.</p>
          </>
        )}
      </div>
    </main>
  );
}
