import { ArrowLeft, CircleCheck, Copy, Download, EllipsisVertical, Monitor, PlusSquare, Share, Smartphone, Sparkles, WifiOff, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Logo } from '../componentes/Marca';
import { Encabezado } from '../componentes/ui';
import { comoApp, DEMO, VERSION, WEB } from '../modo';
import { GRUPO } from '../grupo';

interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// El navegador avisa una sola vez que se puede instalar: se guarda el aviso para usarlo cuando la persona toque «Instalar».
let eventoGuardado: EventoInstalar | null = null;
let instaladaAhora = false;
const oyentes = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  eventoGuardado = e as EventoInstalar;
  oyentes.forEach((f) => f());
});
window.addEventListener('appinstalled', () => {
  instaladaAhora = true;
  eventoGuardado = null;
  oyentes.forEach((f) => f());
});

function useInstalacion() {
  const [, refrescar] = useState(0);
  useEffect(() => {
    const f = () => refrescar((n) => n + 1);
    oyentes.add(f);
    return () => {
      oyentes.delete(f);
    };
  }, []);
  return {
    evento: eventoGuardado,
    instaladaAhora,
    async instalar() {
      const e = eventoGuardado;
      if (!e) return false;
      await e.prompt();
      const { outcome } = await e.userChoice;
      eventoGuardado = null;
      if (outcome === 'accepted') instaladaAhora = true;
      oyentes.forEach((f) => f());
      return outcome === 'accepted';
    },
  };
}

type Equipo = 'android' | 'iphone' | 'compu';
const ua = navigator.userAgent;
const esIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const esAndroid = /Android/.test(ua);
const equipoDetectado: Equipo = esIOS ? 'iphone' : esAndroid ? 'android' : 'compu';
// Navegadores dentro de otras apps (WhatsApp, Facebook, Instagram…) no permiten instalar
const navegadorDeOtraApp = /FBAN|FBAV|Instagram|Line\/|; wv\)|WhatsApp/i.test(ua);
const safariIOS = esIOS && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);

const enlaceInstalar = () => `${window.location.origin}${import.meta.env.BASE_URL}instalar/`;
const FECHA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

function Paso({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-marca-700 text-xs font-bold text-white">{n}</span>
      <span className="pt-1 text-[15px] text-slate-700">{children}</span>
    </li>
  );
}

function Boton({ children }: { children: ReactNode }) {
  return <span className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 align-middle text-[13px] font-semibold text-slate-800 ring-1 ring-slate-200">{children}</span>;
}

/** Lo que gana la persona al instalarla: app propia, sin navegador, sin internet y siempre al día. */
function Ventajas() {
  return (
    <ul className="grid gap-2 text-sm sm:grid-cols-3">
      {[
        [<Smartphone key="i" className="size-4" />, 'App propia', 'Con su ícono, en pantalla completa, sin la barra del navegador.'],
        [<WifiOff key="w" className="size-4" />, 'Sin internet', 'Se abre y funciona aunque no haya señal en el patio.'],
        [<Sparkles key="s" className="size-4" />, 'Siempre al día', 'Cuando hay versión nueva, la app avisa y se actualiza sola.'],
      ].map(([icono, t, d]) => (
        <li key={t as string} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200">
          <b className="flex items-center gap-1.5 text-slate-900">
            <span className="text-trebol-600">{icono}</span> {t}
          </b>
          <span className="text-slate-600">{d}</span>
        </li>
      ))}
    </ul>
  );
}

/** QR y enlace para abrir la página de instalación en otro teléfono. */
function OtroTelefono() {
  const [svg, setSvg] = useState('');
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    import('qrcode').then((m) => m.default.toString(enlaceInstalar(), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setSvg));
  }, []);
  return (
    <section className="tarjeta flex flex-col items-center gap-4 p-5 sm:flex-row">
      {svg && <div className="size-36 shrink-0 rounded-xl bg-white p-2 ring-1 ring-slate-200" dangerouslySetInnerHTML={{ __html: svg }} aria-label="Código QR para instalar" />}
      <div className="min-w-0 flex-1 text-center sm:text-left">
        <h2 className="font-semibold text-slate-900">¿La quieres en otro teléfono?</h2>
        <p className="text-sm text-slate-600">Escanea este código con la cámara del otro teléfono, o mándale el enlace.</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
          <a className="btn-secundario px-3" href={`https://wa.me/?text=${encodeURIComponent(`Instala la app de ${GRUPO.corto}: ${enlaceInstalar()}`)}`} target="_blank" rel="noopener noreferrer">
            Mandar por WhatsApp
          </a>
          <button
            className="btn-secundario px-3"
            onClick={() =>
              navigator.clipboard
                .writeText(enlaceInstalar())
                .then(() => setCopiado(true))
                .catch(() => {})
            }
          >
            <Copy className="size-4" /> {copiado ? 'Enlace copiado' : 'Copiar enlace'}
          </button>
        </div>
      </div>
    </section>
  );
}

/** Guía para instalar: se elige el equipo y se siguen los pasos (o se toca «Instalar» donde el navegador lo permite). */
function GuiaInstalar() {
  const [equipo, setEquipo] = useState<Equipo>(equipoDetectado);
  const { evento, instaladaAhora: lista, instalar } = useInstalacion();
  const [rechazada, setRechazada] = useState(false);

  if (comoApp()) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-trebol-200 bg-trebol-50 p-4 text-sm text-trebol-900">
          <CircleCheck className="mt-0.5 size-5 shrink-0" />
          <span>
            <b className="block">Ya estás usando la app instalada.</b>
            Cuando haya una versión nueva, te aparecerá un aviso para actualizar.
          </span>
        </div>
        <OtroTelefono />
        <Version />
      </div>
    );
  }

  const botonInstalar = evento && (
    <button onClick={async () => setRechazada(!(await instalar()))} className="btn-primario w-full py-4 text-base shadow-lg shadow-marca-900/20">
      <Download className="size-5" /> Instalar {GRUPO.corto} {equipo === 'compu' ? 'en esta computadora' : 'en este teléfono'}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1" role="tablist" aria-label="¿Dónde la vas a instalar?">
        {(
          [
            ['android', 'Android', <Smartphone key="a" className="size-4" />],
            ['iphone', 'iPhone', <Smartphone key="i" className="size-4" />],
            ['compu', 'Computadora', <Monitor key="c" className="size-4" />],
          ] as const
        ).map(([v, n, icono]) => (
          <button
            key={v}
            role="tab"
            aria-selected={equipo === v}
            onClick={() => setEquipo(v)}
            className={`flex h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold transition ${
              equipo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {icono} <span className="truncate">{n}</span>
          </button>
        ))}
      </div>
      {equipo !== equipoDetectado && (
        <p className="text-xs text-slate-500">
          Estos son los pasos para {equipo === 'android' ? 'Android' : equipo === 'iphone' ? 'iPhone' : 'computadora'}: síguelos en ese equipo (abajo hay un código QR para abrir esta página ahí).
        </p>
      )}

      {lista && (
        <div className="flex items-start gap-3 rounded-2xl border border-trebol-200 bg-trebol-50 p-4 text-sm text-trebol-900">
          <CircleCheck className="mt-0.5 size-5 shrink-0" />
          <span>
            <b className="block">¡Listo! {GRUPO.corto} quedó instalada.</b>
            Búscala en tu pantalla de inicio (o en tus apps) con el ícono de {GRUPO.nombre}: se abre sola, sin el navegador. Ya puedes cerrar esta página.
          </span>
        </div>
      )}

      {navegadorDeOtraApp && equipo === equipoDetectado && (
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
          Abriste el enlace dentro de otra app (como WhatsApp). Para instalar, toca el menú{' '}
          <Boton>
            <EllipsisVertical className="size-3.5" />
          </Boton>{' '}
          y elige «Abrir en {esIOS ? 'Safari' : 'Chrome'}» o «Abrir en el navegador».
        </p>
      )}

      {equipo === 'android' && (
        <section className="tarjeta space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Smartphone className="size-5 text-trebol-600" /> Instalar en Android
          </h2>
          {!lista && botonInstalar}
          {rechazada && <p className="text-sm text-slate-600">No se instaló. Puedes volver a intentarlo o seguir los pasos de abajo.</p>}
          <ol className="space-y-3">
            {evento ? (
              <>
                <Paso n={1}>
                  Toca <b>Instalar {GRUPO.corto}</b> (el botón de arriba).
                </Paso>
                <Paso n={2}>
                  Confirma con <Boton>Instalar</Boton>.
                </Paso>
                <Paso n={3}>Ábrela desde tu pantalla de inicio o tus apps. Se abre sola, como cualquier app, sin Chrome.</Paso>
              </>
            ) : (
              <>
                <Paso n={1}>
                  Abre esta página en <b>Chrome</b>.
                </Paso>
                <Paso n={2}>
                  Toca el menú{' '}
                  <Boton>
                    <EllipsisVertical className="size-3.5" />
                  </Boton>{' '}
                  (arriba a la derecha).
                </Paso>
                <Paso n={3}>
                  Elige <Boton>Instalar app</Boton> (o <Boton>Agregar a la pantalla principal</Boton> › <Boton>Instalar</Boton>).
                </Paso>
                <Paso n={4}>Ábrela desde tu pantalla de inicio o tus apps: se abre sola, como cualquier app, sin Chrome.</Paso>
              </>
            )}
          </ol>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            Queda instalada como una app más del teléfono: aparece en tu lista de apps y en Ajustes › Aplicaciones, y se desinstala igual que las demás.
          </p>
        </section>
      )}

      {equipo === 'iphone' && (
        <section className="tarjeta space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Smartphone className="size-5 text-trebol-600" /> Instalar en iPhone o iPad
          </h2>
          {esIOS && !safariIOS && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
              Para instalarla, ábrela en <b>Safari</b> (copia el enlace y pégalo en Safari).
            </p>
          )}
          <ol className="space-y-3">
            <Paso n={1}>
              Abre esta página en <b>Safari</b>.
            </Paso>
            <Paso n={2}>
              Toca{' '}
              <Boton>
                <Share className="size-3.5" /> Compartir
              </Boton>{' '}
              (abajo en el centro; en iPad, arriba a la derecha).
            </Paso>
            <Paso n={3}>
              Baja y elige{' '}
              <Boton>
                <PlusSquare className="size-3.5" /> Agregar a inicio
              </Boton>
              .
            </Paso>
            <Paso n={4}>
              Toca <Boton>Agregar</Boton>. Ábrela desde tu pantalla de inicio: se abre sola, en pantalla completa, sin Safari.
            </Paso>
          </ol>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">En iPhone, Apple no permite un botón de instalar dentro de la página; por eso se hace desde Compartir. Son 3 toques.</p>
        </section>
      )}

      {equipo === 'compu' && (
        <section className="tarjeta space-y-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <Monitor className="size-5 text-trebol-600" /> Instalar en la computadora
          </h2>
          {!lista && botonInstalar}
          <ol className="space-y-3">
            <Paso n={1}>
              Abre esta página en <b>Chrome</b> o <b>Microsoft Edge</b>.
            </Paso>
            <Paso n={2}>
              Haz clic en el ícono de instalar{' '}
              <Boton>
                <Download className="size-3.5" />
              </Boton>{' '}
              a la derecha de la barra de direcciones (o en el menú, «Instalar {GRUPO.corto}»).
            </Paso>
            <Paso n={3}>Se abre en su propia ventana y queda en el menú Inicio, el escritorio o el Dock.</Paso>
          </ol>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">En Mac con Safari: menú Archivo › «Agregar al Dock».</p>
        </section>
      )}

      <Ventajas />
      <OtroTelefono />
      <Version />
    </div>
  );
}

/** Versión que se está usando (solo en la versión web). */
export function Version({ className = '' }: { className?: string }) {
  if (!WEB) return null;
  return (
    <p className={`text-center text-xs text-slate-500 ${className}`}>
      {GRUPO.corto} <b>beta {VERSION.numero}</b>
      {VERSION.fecha && ` · actualizada el ${FECHA.format(new Date(VERSION.fecha))}`}
      {VERSION.commit && ` · ${VERSION.commit}`}
      <span className="block">Se actualiza sola: cuando haya una versión nueva te aparecerá un aviso.</span>
    </p>
  );
}

/** Página «Instalar la app» dentro de la app (con sesión). */
export function Instalar() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado titulo="Instalar la app" subtitulo="Tenla como app propia en el celular o en la computadora." />
      {DEMO && !WEB ? (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Esto es una demostración dentro de Claude. La versión publicada en su propia dirección se instala desde esta página en Android, iPhone y computadora.
        </p>
      ) : (
        <GuiaInstalar />
      )}
    </div>
  );
}

/** Página pública de instalación (sin entrar): es la que se comparte por WhatsApp o con el QR. */
export function PantallaInstalar() {
  return (
    <div className="min-h-dvh bg-fondo pb-10">
      <header className="pt-seguro bg-marca-800">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <Logo claro />
          <span className="rounded-full bg-oro-400 px-2.5 py-1 text-[11px] font-extrabold text-marca-950 uppercase">Beta</span>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-marca-700 hover:underline">
          <ArrowLeft className="size-4" /> Entrar a la app
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Instala {GRUPO.corto}</h1>
          <p className="text-slate-600">Elige dónde la vas a usar y sigue los pasos. Queda como una app propia, con su ícono.</p>
        </div>
        <GuiaInstalar />
      </main>
    </div>
  );
}

const CLAVE_OCULTO = `${GRUPO.clave}.instalar.oculto`;

/** Aviso arriba de la pantalla en el celular mientras la app no esté instalada. */
export function BannerInstalar() {
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_OCULTO) === '1';
    } catch {
      return false;
    }
  });
  const { instaladaAhora: lista } = useInstalacion();
  if (!WEB || oculto || comoApp() || lista || (!esAndroid && !esIOS)) return null;
  return (
    <div className="no-imprimir flex items-center gap-3 bg-trebol-600 px-4 py-2 text-sm text-white">
      <Download className="size-4 shrink-0" />
      <Link to="/instalar" className="flex-1 font-semibold underline-offset-2 hover:underline">
        Instala {GRUPO.corto} en tu teléfono: se abre como app propia, sin el navegador.
      </Link>
      <button
        className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/15"
        aria-label="Ocultar aviso de instalar"
        onClick={() => {
          setOculto(true);
          try {
            localStorage.setItem(CLAVE_OCULTO, '1');
          } catch {
            /* sin almacenamiento */
          }
        }}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
