// Avisos de lo registrado sin señal: lo que espera en el teléfono, lo que ya se envió y lo que el servidor rechazó.
import { CircleAlert, CircleCheck, CloudOff, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router';
import { descartarRechazado, olvidarEnviados, sincronizar, usePendientes, useSinSenal } from '../pendientes';

export function AvisoPendientes() {
  const { cola, rechazados, enviados, enviando } = usePendientes();
  const sinSenal = useSinSenal();

  // «Listo» se quita solo
  useEffect(() => {
    if (!enviados.length) return;
    const t = setTimeout(olvidarEnviados, 9000);
    return () => clearTimeout(t);
  }, [enviados]);

  if (!cola.length && !rechazados.length && !enviados.length && !sinSenal) return null;
  return (
    <div className="no-imprimir mx-auto w-full max-w-5xl space-y-2 px-4 pt-3 md:px-8" aria-live="polite">
      {(cola.length > 0 || sinSenal) && (
        <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
          {enviando ? <LoaderCircle className="mt-0.5 size-5 shrink-0 animate-spin text-amber-700" /> : <CloudOff className="mt-0.5 size-5 shrink-0 text-amber-700" />}
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              {enviando
                ? 'Volvió la señal: enviando lo guardado…'
                : cola.length === 0
                  ? 'Sin señal. Lo que registres se guarda en este teléfono.'
                  : cola.length === 1
                    ? '1 registro guardado en este teléfono'
                    : `${cola.length} registros guardados en este teléfono`}
            </p>
            {cola.length > 0 && (
              <>
                <ul className="mt-1 space-y-0.5 text-amber-900">
                  {cola.map((p) => (
                    <li key={p.id} className="truncate">
                      · {p.titulo}
                    </li>
                  ))}
                </ul>
                {!enviando && <p className="mt-1 text-xs text-amber-800">Se envían solos, en orden, cuando vuelva la señal. No cierres sesión mientras tanto.</p>}
              </>
            )}
          </div>
          {cola.length > 0 && !enviando && !sinSenal && (
            <button type="button" onClick={() => void sincronizar()} className="btn-secundario shrink-0 px-2.5 py-1.5 text-xs">
              <RefreshCw className="size-3.5" /> Reintentar
            </button>
          )}
        </div>
      )}

      {enviados.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl bg-trebol-50 p-3 text-sm text-trebol-900 ring-1 ring-trebol-200">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-trebol-600" />
          <p className="min-w-0 flex-1">
            <b>Listo, ya se envió:</b> {enviados.join(' · ')}
          </p>
          <button type="button" onClick={olvidarEnviados} className="rounded-lg p-0.5 text-trebol-700 hover:bg-trebol-100" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
      )}

      {rechazados.map((r) => (
        <div key={r.id} className="flex items-start gap-3 rounded-2xl bg-red-50 p-3 text-sm text-red-950 ring-1 ring-red-200">
          <CircleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div className="min-w-0 flex-1">
            <p>
              <b>No se pudo enviar «{r.titulo}».</b> {r.motivo}
            </p>
            <p className="mt-1 text-xs text-red-800">No se guardó nada encima de lo que ya estaba registrado. Revisa el carro y, si hace falta, vuelve a registrarlo.</p>
            <div className="mt-2 flex gap-2">
              <Link to={`/carros/${r.carro_id}`} className="btn-secundario px-2.5 py-1.5 text-xs">
                Ver el carro
              </Link>
              <button type="button" onClick={() => descartarRechazado(r.id)} className="btn-secundario px-2.5 py-1.5 text-xs">
                Entendido
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
