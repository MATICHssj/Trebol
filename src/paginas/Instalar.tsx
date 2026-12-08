import { CircleCheck, Download, Monitor, Smartphone } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Encabezado } from '../componentes/ui';
import { DEMO } from '../modo';

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let eventoGuardado: EventoInstalar | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  eventoGuardado = e as EventoInstalar;
});

function Paso({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-marca-100 text-xs font-bold text-marca-800">{n}</span>
      <span className="pt-0.5 text-sm text-slate-700">{children}</span>
    </li>
  );
}

export function Instalar() {
  const [evento, setEvento] = useState<EventoInstalar | null>(eventoGuardado);
  const [hayApk, setHayApk] = useState(false);
  const instalada = window.matchMedia('(display-mode: standalone)').matches;

  useEffect(() => {
    const fn = (e: Event) => {
      e.preventDefault();
      eventoGuardado = e as EventoInstalar;
      setEvento(eventoGuardado);
    };
    window.addEventListener('beforeinstallprompt', fn);
    if (!DEMO) fetch('/descargas/trebol.apk', { method: 'HEAD' })
      .then((r) => setHayApk(r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')))
      .catch(() => {});
    return () => window.removeEventListener('beforeinstallprompt', fn);
  }, []);

  async function instalar() {
    if (!evento) return;
    await evento.prompt();
    await evento.userChoice;
    eventoGuardado = null;
    setEvento(null);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado titulo="Instalar la app" subtitulo="Tenla con su propio ícono en el celular o en la computadora." />

      {DEMO && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Esto es una demostración dentro de Claude. Cuando la app esté publicada en su propia dirección, desde esta página se instala en
          el celular (también como APK de Android) y en la computadora.
        </p>
      )}
      {instalada ? (
        <div className="flex items-center gap-3 rounded-2xl border border-trebol-200 bg-trebol-50 p-4 text-sm text-trebol-800">
          <CircleCheck className="size-5 shrink-0" /> Ya estás usando la app instalada.
        </div>
      ) : (
        evento && (
          <button onClick={instalar} className="btn-primario w-full py-3.5 text-base">
            <Download className="size-5" /> Instalar Trébol en este dispositivo
          </button>
        )
      )}

      <section className="tarjeta p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <Smartphone className="size-5 text-marca-700" /> Android
        </h2>
        {hayApk && (
          <a href="/descargas/trebol.apk" download className="btn-secundario mb-4 w-full">
            <Download className="size-4" /> Descargar APK
          </a>
        )}
        <ol className="space-y-2.5">
          {hayApk ? (
            <>
              <Paso n={1}>Descarga el APK y ábrelo.</Paso>
              <Paso n={2}>Si Android lo pide, permite «Instalar apps de origen desconocido» para Chrome o el administrador de archivos.</Paso>
              <Paso n={3}>Abre Trébol desde tu pantalla de inicio.</Paso>
            </>
          ) : (
            <>
              <Paso n={1}>Abre esta página en Chrome.</Paso>
              <Paso n={2}>Toca el menú ⋮ (arriba a la derecha) y elige «Instalar app» o «Agregar a pantalla principal».</Paso>
              <Paso n={3}>Listo: aparecerá el ícono de Trébol con tus otras apps.</Paso>
            </>
          )}
        </ol>
      </section>

      <section className="tarjeta p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <Monitor className="size-5 text-marca-700" /> Computadora (Windows o Mac)
        </h2>
        <ol className="space-y-2.5">
          <Paso n={1}>Abre esta página en Chrome o Microsoft Edge.</Paso>
          <Paso n={2}>Haz clic en el ícono de instalar (una pantalla con flecha) a la derecha de la barra de direcciones, o en el menú elige «Instalar Trébol».</Paso>
          <Paso n={3}>Se abrirá en su propia ventana y quedará en el menú Inicio y en el escritorio.</Paso>
        </ol>
      </section>

      <section className="tarjeta p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
          <Smartphone className="size-5 text-slate-500" /> iPhone
        </h2>
        <ol className="space-y-2.5">
          <Paso n={1}>Abre esta página en Safari.</Paso>
          <Paso n={2}>Toca el botón Compartir (cuadro con flecha hacia arriba).</Paso>
          <Paso n={3}>Elige «Agregar a pantalla de inicio».</Paso>
        </ol>
      </section>
    </div>
  );
}
