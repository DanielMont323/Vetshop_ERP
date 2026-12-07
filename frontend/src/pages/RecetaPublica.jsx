import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Paperclip, PawPrint, Printer } from 'lucide-react';
import { API_BASE_URL, mensajeDeError, recetaPublicaAPI } from '../services/api';
import { formatearCantidad, formatearFecha } from '../utils/formato';

// Página PÚBLICA: el propietario abre la receta que le mandaron por WhatsApp (el enlace vence a los 7 días).
export default function RecetaPublica() {
  const { token } = useParams();
  const [receta, setReceta] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    recetaPublicaAPI.ver(token)
      .then(r => setReceta(r.data.datos))
      .catch(e => setError(mensajeDeError(e, 'No se pudo abrir la receta. Intenta más tarde.')));
  }, [token]);

  return (
    <main className="min-h-dvh bg-slate-50 p-3 sm:p-6 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl rounded-xl bg-white shadow p-4 sm:p-6 space-y-4 print:shadow-none">
        <header className="flex items-center gap-2 text-emerald-700">
          <PawPrint /> <span className="text-lg font-semibold">Huellitas Vetshop</span>
          {receta?.sucursal && <span className="text-sm text-slate-500">· {receta.sucursal}</span>}
        </header>

        {error && <p className="rounded-lg bg-red-50 p-3 text-red-700">{error}</p>}
        {!error && !receta && <p className="text-slate-500">Cargando receta…</p>}

        {receta && (
          <>
            <h1 className="text-xl font-semibold">Receta R-{receta.folio}</h1>
            <dl className="grid sm:grid-cols-2 gap-3 text-sm">
              <div><dt className="text-slate-500">Fecha</dt><dd>{formatearFecha(receta.fechaReceta)}</dd></div>
              <div><dt className="text-slate-500">Médico</dt><dd>{receta.medico.nombre} · Céd. {receta.medico.cedula}</dd></div>
              <div><dt className="text-slate-500">Propietario</dt><dd>{receta.propietario}</dd></div>
              <div><dt className="text-slate-500">Paciente</dt><dd>{receta.paciente.nombre} ({receta.paciente.especie})</dd></div>
            </dl>

            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {receta.partidas.map((p, i) => (
                <li key={i} className="p-3">
                  <div className="flex justify-between gap-3 font-medium"><span>{p.nombre}</span><span className="shrink-0">{formatearCantidad(p.cantidadPrescrita, p.unidad)}</span></div>
                  {p.indicaciones && <p className="text-sm text-slate-600">{p.indicaciones}</p>}
                </li>
              ))}
            </ul>
            {receta.observaciones && <p className="text-sm"><span className="text-slate-500">Observaciones: </span>{receta.observaciones}</p>}

            <div className="flex flex-wrap gap-3 print:hidden">
              {receta.archivo && (
                <a href={`${API_BASE_URL}/receta-publica/${token}/archivo`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-emerald-700">
                  <Paperclip size={16} /> Ver receta original
                </a>
              )}
              <button type="button" onClick={() => window.print()} className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2"><Printer size={16} /> Imprimir o guardar PDF</button>
            </div>
            <p className="text-xs text-slate-500">
              {receta.validada ? 'Receta revisada por el médico responsable de la tienda.' : 'Receta registrada en la tienda.'} Este enlace es válido hasta el {formatearFecha(receta.vence)}.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
