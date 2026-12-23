import { RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEMO, WEB } from '../modo';
import { GRUPO } from '../grupo';

/**
 * Registra el service worker (la app funciona sin internet y se instala como app) y, cuando se
 * publica una versión nueva en la nube, avisa con «Actualizar». Busca versión nueva al abrirla y cada 30 minutos.
 */
export function AvisoActualizacion() {
  const [esperando, setEsperando] = useState<ServiceWorker | null>(null);
  const [actualizando, setActualizando] = useState(false);

  useEffect(() => {
    if (import.meta.env.DEV || (DEMO && !WEB) || !('serviceWorker' in navigator)) return;
    const base = import.meta.env.BASE_URL;
    let registro: ServiceWorkerRegistration | undefined;
    let recargando = false;

    const alCambiar = () => {
      // El service worker nuevo ya tomó el control: recargar para usar la versión nueva
      if (recargando) return;
      recargando = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', alCambiar);

    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((r) => {
        registro = r;
        if (r.waiting && navigator.serviceWorker.controller) setEsperando(r.waiting);
        r.addEventListener('updatefound', () => {
          const nuevo = r.installing;
          nuevo?.addEventListener('statechange', () => {
            // Solo hay "versión nueva" si ya había una funcionando (la primera instalación no avisa)
            if (nuevo.state === 'installed' && navigator.serviceWorker.controller) setEsperando(nuevo);
          });
        });
      })
      .catch(() => {});

    const buscar = () => registro?.update().catch(() => {});
    const cada = window.setInterval(buscar, 30 * 60_000);
    const alVolver = () => document.visibilityState === 'visible' && buscar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(cada);
      document.removeEventListener('visibilitychange', alVolver);
      navigator.serviceWorker.removeEventListener('controllerchange', alCambiar);
    };
  }, []);

  if (!esperando) return null;
  return (
    <div className="no-imprimir pb-seguro fixed inset-x-3 bottom-[76px] z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl bg-marca-900 p-3 text-sm text-white shadow-xl md:bottom-4" role="status">
      <RefreshCw className={`size-5 shrink-0 text-oro-300 ${actualizando ? 'animate-spin' : ''}`} />
      <span className="flex-1">
        <b className="block">Hay una versión nueva de {GRUPO.corto}</b>
        <span className="text-white/75">Actualiza para tener lo más reciente.</span>
      </span>
      <button
        className="rounded-xl bg-exito-500 px-3 py-2 font-semibold hover:bg-exito-600"
        disabled={actualizando}
        onClick={() => {
          setActualizando(true);
          esperando.postMessage({ type: 'SKIP_WAITING' });
          // Por si el navegador no avisa del cambio
          window.setTimeout(() => window.location.reload(), 4000);
        }}
      >
        Actualizar
      </button>
    </div>
  );
}
