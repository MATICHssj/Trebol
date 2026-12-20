// Trébol Agencias: el sitio para clientes (catálogo de autos). También se ve dentro de la app del equipo como vista previa.
import '@fontsource-variable/plus-jakarta-sans';
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Handshake,
  MapPin,
  MessageCircle,
  Navigation,
  Palette,
  Phone,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { enlaceComoLlegar, enlaceWaze } from '../../shared/mapas';
import type { CarroPublico, Promocion } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { Emblema, IconoGrupo } from '../componentes/Marca';
import { Cargando, MensajeError } from '../componentes/ui';
import { DEMO, rutaClientes, rutaEquipo, SITIO_CLIENTES, WEB } from '../modo';
import { useSesion } from '../sesion';
import { colorHex, numero, precio, useDatos } from '../util';
import { AutoIlustrado, CARROCERIAS, carroceria, esOscuro, SiluetaCarroceria, type Carroceria } from './autos';
import { enlaceAuto, FICHA_EN_ENLACE, fichaDelEnlace } from './enlaces';
import { GRUPO } from '../grupo';

/** Enlace público (para compartir o para un QR): va al catálogo de Trébol Agencias. La demo como artefacto no tiene dirección propia. */
export { enlacePublico } from './enlaces';

const FECHA_CORTA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const hasta = (f: string) => FECHA_CORTA.format(new Date(`${f}T12:00:00Z`));
/** Inicio del catálogo: la raíz en el sitio para clientes; /catalogo dentro de la app del equipo. */
const INICIO = SITIO_CLIENTES ? '/' : '/catalogo';
const precioFinal = (c: CarroPublico) => c.sale_price ?? c.price;
const conOferta = (c: CarroPublico) => c.sale_price !== null || !!c.promo_text;

function telefonoWhatsApp(tel: string) {
  const d = tel.replace(/\D/g, '');
  return d.length === 10 ? `52${d}` : d;
}

const PRESUPUESTOS = [
  { valor: '300', nombre: 'Hasta $300 mil', min: 0, max: 300_000 },
  { valor: '500', nombre: '$300 a $500 mil', min: 300_000, max: 500_000 },
  { valor: '800', nombre: '$500 a $800 mil', min: 500_000, max: 800_000 },
  { valor: 'mas', nombre: 'Más de $800 mil', min: 800_000, max: Infinity },
];

const ORDENES = [
  { valor: '', nombre: 'Recomendados' },
  { valor: 'precio', nombre: 'Menor precio' },
  { valor: 'precio-desc', nombre: 'Mayor precio' },
  { valor: 'anio', nombre: 'Más recientes' },
  { valor: 'km', nombre: 'Menos kilómetros' },
];

/** Lleva a una sección de la portada (desde cualquier página del sitio). */
function useIrA() {
  const navegar = useNavigate();
  return (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else {
      navegar(INICIO);
      setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
    }
  };
}

function Marca({ claro = true }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <IconoGrupo className="size-9" fondo={claro ? '#ffffff' : '#0b1220'} hojas="#22a052" />
      <span className="leading-none">
        <span className={`block font-auto text-[17px] font-extrabold tracking-tight ${claro ? 'text-white' : 'text-slate-950'}`}>{GRUPO.clientes}</span>
        <span className={`block text-[11px] font-semibold tracking-wide ${claro ? 'text-white/60' : 'text-slate-500'}`}>
          {(GRUPO.clientes === GRUPO.nombre ? GRUPO.lemaClientes : GRUPO.nombre).toUpperCase()}
        </span>
      </span>
    </span>
  );
}

function MarcoPublico({ children }: { children: ReactNode }) {
  const { yo } = useSesion();
  const irA = useIrA();
  return (
    <div className="min-h-dvh bg-[#f5f7fb] font-auto text-slate-900">
      {yo && SITIO_CLIENTES && (
        <div className="flex items-center justify-between gap-3 bg-black px-4 py-2 text-[13px] text-white">
          <span>
            Entraste como <b>{yo.name}</b> en la app del equipo
          </span>
          <a href={rutaEquipo('/')} className="font-semibold underline-offset-2 hover:underline">
            Ir a la app del equipo
          </a>
        </div>
      )}
      {yo && !SITIO_CLIENTES && (
        <div className="flex items-center justify-between gap-3 bg-black px-4 py-2 text-[13px] text-white">
          <span>
            Estás viendo lo que ve un <b>cliente</b>
            {WEB && (
              <>
                {' · '}
                <a href={rutaClientes('/')} target="_blank" rel="noopener" className="font-semibold underline-offset-2 hover:underline">
                  Abrir {GRUPO.clientes}
                </a>
              </>
            )}
          </span>
          <Link to="/" className="font-semibold underline-offset-2 hover:underline">
            Volver a la app
          </Link>
        </div>
      )}
      {DEMO && (
        <p className="bg-oro-400 px-4 py-1 text-center text-[12px] font-semibold text-slate-950">
          {GRUPO.avisoDemo ?? (WEB ? 'Versión beta: autos, precios y promociones de ejemplo.' : 'Demostración: autos, precios y promociones de ejemplo.')}
        </p>
      )}
      <header className="pt-seguro sticky top-0 z-40 border-b border-white/10 bg-noche/90 text-white backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 md:px-8">
          <Link to={INICIO} aria-label={`${GRUPO.clientes}, inicio`}>
            <Marca />
          </Link>
          <nav className="hidden items-center gap-1 text-sm font-semibold md:flex" aria-label="Secciones">
            {[
              ['autos', 'Autos'],
              ['ofertas', 'Ofertas'],
              ['tipos', 'Por tipo'],
              ['agencias', 'Agencias'],
            ].map(([id, n]) => (
              <button key={id} onClick={() => irA(id)} className="rounded-full px-3.5 py-2 text-white/80 transition hover:bg-white/10 hover:text-white">
                {n}
              </button>
            ))}
          </nav>
          <button onClick={() => irA('autos')} className="rounded-full bg-trebol-500 px-4 py-2 text-sm font-bold text-white shadow-lg shadow-trebol-500/25 transition hover:bg-trebol-600">
            Ver autos
          </button>
        </div>
      </header>
      <main>{children}</main>
      <Pie />
    </div>
  );
}

function Pie() {
  const { datos: agencias } = useDatos(() => api<AgenciaPublica[]>('/publico/agencias'), []);
  const irA = useIrA();
  return (
    <footer className="bg-noche text-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-[1.3fr_1fr_1fr] md:px-8">
        <div>
          <Marca />
          <p className="mt-4 max-w-sm text-sm text-white/65">
            Autos nuevos y seminuevos en las agencias de {GRUPO.nombre}. Precio claro, el auto donde lo ves y quién te atiende en cada agencia.
          </p>
        </div>
        <div>
          <h2 className="text-xs font-bold tracking-widest text-white/50 uppercase">Agencias</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {(agencias ?? []).map((a) => (
              <li key={a.id}>
                <b className="block text-white">{a.name}</b>
                {a.address && <span className="text-white/60">{a.address}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-bold tracking-widest text-white/50 uppercase">Explora</h2>
          <ul className="mt-3 space-y-2 text-sm text-white/80">
            {[
              ['autos', 'Todos los autos'],
              ['ofertas', 'Ofertas y promociones'],
              ['tipos', 'SUVs, sedanes y pickups'],
              ['agencias', 'Cómo llegar'],
            ].map(([id, n]) => (
              <li key={id}>
                <button onClick={() => irA(id)} className="hover:text-white hover:underline">
                  {n}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-white/50 md:flex-row md:items-center md:justify-between md:px-8">
          <p>Precios en pesos mexicanos, sujetos a cambio sin previo aviso. Pregunta por la referencia del auto en la agencia.</p>
          {SITIO_CLIENTES ? (
            <a href={rutaEquipo('/')} className="font-semibold text-white/70 hover:text-white hover:underline">
              ¿Trabajas en {GRUPO.nombre}? App del equipo
            </a>
          ) : (
            <Link to="/entrar" className="font-semibold text-white/70 hover:text-white hover:underline">
              Acceso para personal
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}

interface AgenciaPublica {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  lat: number | null;
  lng: number | null;
}

/** Foto del auto, o su ilustración si todavía no tiene fotos. */
function ImagenAuto({ c, className = '', fondo = 'claro' }: { c: CarroPublico; className?: string; fondo?: 'claro' | 'oscuro' }) {
  if (c.cover_photo_id) return <img src={urlFoto(c.cover_photo_id)} alt={`${c.brand} ${c.model}`} loading="lazy" className={`object-cover ${className}`} />;
  return <AutoIlustrado modelo={c.model} color={c.color} fondo={fondo} className={className} />;
}

function Precio({ c, grande }: { c: CarroPublico; grande?: boolean }) {
  if (c.price === null) return <span className={`font-extrabold text-slate-950 ${grande ? 'text-2xl' : 'text-lg'}`}>Pregunta el precio</span>;
  const oferta = c.sale_price !== null;
  return (
    <div className="leading-tight">
      {oferta && <div className={`text-slate-400 line-through tabular-nums ${grande ? 'text-base' : 'text-xs'}`}>{precio(c.price)}</div>}
      <div className={`font-extrabold tracking-tight text-slate-950 tabular-nums ${grande ? 'text-4xl' : 'text-[22px]'}`}>{precio(oferta ? c.sale_price : c.price)}</div>
    </div>
  );
}

function Ahorro({ c }: { c: CarroPublico }) {
  if (c.sale_price === null || c.price === null) return null;
  return <span className="rounded-full bg-trebol-100 px-2.5 py-1 text-xs font-bold text-trebol-800">Ahorras {precio(c.price - c.sale_price)}</span>;
}

function TarjetaAuto({ c, className = '' }: { c: CarroPublico; className?: string }) {
  const km = c.condition === 'nuevo' ? '0 km' : c.mileage !== null ? `${numero(c.mileage)} km` : null;
  return (
    <Link
      to={`/catalogo/${c.id}`}
      className={`group flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(15,23,42,.05),0_12px_32px_-16px_rgba(15,23,42,.25)] ring-1 ring-slate-200/70 transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_48px_-20px_rgba(15,23,42,.35)] ${className}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
        <ImagenAuto c={c} className="size-full transition duration-500 group-hover:scale-[1.04]" />
        <span className="absolute top-3 left-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold tracking-wide text-slate-900 uppercase shadow-sm">
          {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
        </span>
        {conOferta(c) && (
          <span className="absolute top-3 right-3 inline-flex max-w-[60%] items-center gap-1 truncate rounded-full bg-oro-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 shadow-sm">
            <Tag className="size-3 shrink-0" /> <span className="truncate">{c.promo_text ?? 'Oferta'}</span>
          </span>
        )}
        {c.en_camino && c.agencia && (
          <span className="absolute bottom-3 left-3 rounded-full bg-noche/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">Llega pronto a {c.agencia.name}</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
          {c.year ?? ''} · {c.brand}
        </p>
        <h3 className="mt-0.5 text-xl leading-tight font-extrabold tracking-tight text-slate-950">
          {c.model} {c.version && <span className="font-semibold text-slate-500">{c.version}</span>}
        </h3>
        <ul className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-[13px] text-slate-600">
          {km && (
            <li className="flex items-center gap-1">
              <Gauge className="size-3.5 text-slate-400" /> {km}
            </li>
          )}
          {c.transmission && (
            <li className="flex items-center gap-1">
              <Settings2 className="size-3.5 text-slate-400" /> {c.transmission}
            </li>
          )}
          {c.agencia && (
            <li className="flex items-center gap-1">
              <MapPin className="size-3.5 text-slate-400" /> {c.agencia.name}
            </li>
          )}
        </ul>
        <div className="mt-auto flex items-end justify-between gap-2 border-t border-slate-100 pt-4">
          <div>
            <Precio c={c} />
            <div className="mt-1">
              <Ahorro c={c} />
            </div>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-950 text-white transition group-hover:bg-trebol-500">
            <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
    </Link>
  );
}

function Seccion({ id, eyebrow, titulo, children, accion, oscuro }: { id?: string; eyebrow?: string; titulo: string; children: ReactNode; accion?: ReactNode; oscuro?: boolean }) {
  return (
    <section id={id} className={`scroll-mt-20 ${oscuro ? 'bg-noche text-white' : ''}`}>
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            {eyebrow && <p className={`text-xs font-bold tracking-widest uppercase ${oscuro ? 'text-trebol-300' : 'text-trebol-600'}`}>{eyebrow}</p>}
            <h2 className="mt-1 text-3xl leading-tight font-extrabold tracking-tight md:text-4xl">{titulo}</h2>
          </div>
          {accion}
        </div>
        {children}
      </div>
    </section>
  );
}

export function Catalogo() {
  const [params, setParams] = useSearchParams();
  const tipo = params.get('tipo') ?? '';
  const forma = (params.get('carroceria') ?? '') as '' | Carroceria;
  const presupuesto = params.get('presupuesto') ?? '';
  const agencia = params.get('agencia') ?? '';
  const orden = params.get('orden') ?? '';
  const q = params.get('q') ?? '';
  const [texto, setTexto] = useState(q);
  const irA = useIrA();

  const { datos: todos, error, cargando, recargar } = useDatos(() => api<CarroPublico[]>('/publico/catalogo'), []);
  const { datos: promos } = useDatos(() => api<Promocion[]>('/publico/promociones'), []);
  const { datos: agencias } = useDatos(() => api<AgenciaPublica[]>('/publico/agencias'), []);

  const poner = (cambios: Record<string, string>, ir = false) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p, { replace: true, preventScrollReset: true });
    if (ir) setTimeout(() => irA('autos'), 50);
  };

  // Un enlace con #autos, #ofertas… (por ejemplo, el cartel de una agencia) baja a esa sección al abrir
  const { hash } = useLocation();
  const listo = !!todos;
  useEffect(() => {
    const seccion = /^#[a-z]+$/.test(hash) ? document.getElementById(hash.slice(1)) : null;
    if (listo && seccion) setTimeout(() => seccion.scrollIntoView({ block: 'start' }), 100);
  }, [listo, hash]);

  const lista = todos ?? [];
  const filtrados = useMemo(() => {
    const t = q.trim().toLowerCase();
    const rango = PRESUPUESTOS.find((x) => x.valor === presupuesto);
    const r = lista.filter((c) => {
      if (tipo && c.condition !== tipo) return false;
      if (forma && carroceria(c.model) !== forma) return false;
      if (agencia && c.agencia?.id !== agencia) return false;
      const p = precioFinal(c);
      if (rango && (p === null || p < rango.min || p >= rango.max)) return false;
      if (t && !`${c.brand} ${c.model} ${c.version ?? ''} ${c.color ?? ''} ${c.year ?? ''} ${c.transmission ?? ''}`.toLowerCase().includes(t)) return false;
      return true;
    });
    const n = (v: number | null, alto = Infinity) => v ?? alto;
    if (orden === 'precio') r.sort((a, b) => n(precioFinal(a)) - n(precioFinal(b)));
    if (orden === 'precio-desc') r.sort((a, b) => n(precioFinal(b), -1) - n(precioFinal(a), -1));
    if (orden === 'anio') r.sort((a, b) => n(b.year, 0) - n(a.year, 0));
    if (orden === 'km') r.sort((a, b) => (a.condition === 'nuevo' ? 0 : n(a.mileage)) - (b.condition === 'nuevo' ? 0 : n(b.mileage)));
    if (!orden) r.sort((a, b) => Number(conOferta(b)) - Number(conOferta(a)));
    return r;
  }, [lista, tipo, forma, agencia, presupuesto, orden, q]);

  const ofertas = lista.filter(conOferta);
  // Para la portada: un auto con oferta, de preferencia SUV y de un color que luzca sobre el fondo oscuro
  const luce = (c: CarroPublico) => !!c.cover_photo_id || !esOscuro(colorHex(c.color));
  const protagonista =
    ofertas.find((c) => carroceria(c.model) === 'suv' && luce(c)) ??
    ofertas.find(luce) ??
    lista.find((c) => carroceria(c.model) === 'suv' && luce(c)) ??
    lista[0];
  const hayFiltros = !!(tipo || forma || presupuesto || agencia || q);
  const porAgencia = (id: string) => lista.filter((c) => c.agencia?.id === id).length;

  function buscar(e: FormEvent) {
    e.preventDefault();
    poner({ q: texto.trim() }, true);
  }

  const chip = (activo: boolean) =>
    `inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${
      activo ? 'bg-slate-950 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300'
    }`;

  return (
    <MarcoPublico>
      {/* Portada */}
      <section className="relative overflow-hidden bg-noche text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_60%,rgba(34,160,82,0.28),transparent_55%),radial-gradient(ellipse_at_10%_0%,rgba(47,116,224,0.35),transparent_50%)]" />
        <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -top-24 -left-24 size-96 opacity-[0.05]" aria-hidden>
          <Emblema color="#fff" />
        </svg>
        <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pt-10 pb-14 md:grid-cols-[1.05fr_1fr] md:px-8 md:pt-16 md:pb-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold tracking-wide text-trebol-300 uppercase ring-1 ring-white/15">
              <Sparkles className="size-3.5" /> Nuevos y seminuevos
            </p>
            <h1 className="mt-4 text-[40px] leading-[1.02] font-extrabold tracking-tight md:text-6xl">
              Tu próximo auto
              <br />
              <span className="bg-gradient-to-r from-trebol-300 to-oro-300 bg-clip-text text-transparent">te espera en {GRUPO.corto}.</span>
            </h1>
            <p className="mt-4 max-w-lg text-lg text-white/70">
              Precios claros, ofertas reales del mes y el auto esperándote en la agencia que te queda más cerca.
            </p>
            <form onSubmit={buscar} className="mt-7 flex max-w-xl gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-black/30">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  className="h-12 w-full rounded-xl pr-3 pl-10 text-base text-slate-900 outline-none placeholder:text-slate-400"
                  placeholder={`¿Qué auto buscas? ${GRUPO.ejemploBusqueda}`}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  aria-label="Buscar autos"
                />
              </div>
              <button className="rounded-xl bg-trebol-500 px-5 font-bold text-white transition hover:bg-trebol-600">Buscar</button>
            </form>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3">
              {[
                [lista.length, 'autos disponibles'],
                [agencias?.length ?? 0, 'agencias'],
                [ofertas.length, 'con oferta'],
              ].map(([n, t]) => (
                <div key={t as string}>
                  <dt className="sr-only">{t}</dt>
                  <dd>
                    <b className="block text-3xl font-extrabold tabular-nums">{n}</b>
                    <span className="text-sm text-white/60">{t}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          {protagonista && (
            <Link to={`/catalogo/${protagonista.id}`} className="group relative block">
              <div className="overflow-hidden rounded-[2rem] ring-1 ring-white/10">
                <ImagenAuto c={protagonista} fondo="oscuro" className="aspect-[40/17] w-full transition duration-500 group-hover:scale-[1.04]" />
              </div>
              <div className="relative mx-3 -mt-5 flex items-end justify-between gap-3 rounded-2xl bg-slate-800/90 p-3.5 shadow-xl shadow-black/40 ring-1 ring-white/15 backdrop-blur-md md:mx-6">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-widest text-white/60 uppercase">
                    {protagonista.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'} · {protagonista.year}
                  </p>
                  <p className="truncate text-lg font-extrabold">
                    {protagonista.brand} {protagonista.model}
                  </p>
                  {protagonista.promo_text && <p className="truncate text-sm font-semibold text-oro-300">{protagonista.promo_text}</p>}
                </div>
                <span className="shrink-0 text-right">
                  <span className="block text-xl font-extrabold tabular-nums">{precio(precioFinal(protagonista)) ?? 'Pregunta'}</span>
                  <span className="text-xs text-white/60">Ver auto →</span>
                </span>
              </div>
            </Link>
          )}
        </div>
      </section>

      {/* Explora por tipo */}
      <Seccion id="tipos" eyebrow="Explora" titulo="¿Qué tipo de auto buscas?">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {CARROCERIAS.map((t) => {
            const n = lista.filter((c) => carroceria(c.model) === t.valor).length;
            const activo = forma === t.valor;
            return (
              <button
                key={t.valor}
                onClick={() => poner({ carroceria: activo ? '' : t.valor }, true)}
                aria-pressed={activo}
                disabled={n === 0 && !activo}
                className={`group rounded-3xl p-5 text-left transition disabled:opacity-50 ${activo ? 'bg-slate-950 text-white' : 'bg-white ring-1 ring-slate-200 enabled:hover:-translate-y-0.5 enabled:hover:shadow-lg'}`}
              >
                <SiluetaCarroceria tipo={t.valor} className={`h-12 w-auto transition group-hover:translate-x-1 ${activo ? 'text-trebol-300' : 'text-slate-800'}`} />
                <b className="mt-4 block text-lg font-extrabold">{t.plural}</b>
                <span className={`text-sm ${activo ? 'text-white/60' : 'text-slate-500'}`}>{n === 0 ? 'Sin autos por ahora' : n === 1 ? '1 disponible' : `${n} disponibles`}</span>
              </button>
            );
          })}
        </div>
      </Seccion>

      {/* Ofertas y promociones */}
      {(ofertas.length > 0 || (promos?.length ?? 0) > 0) && (
        <Seccion id="ofertas" eyebrow="Ofertas del mes" titulo="Aprovecha antes de que se acaben" oscuro>
          <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:-mx-8 md:px-8">
            {(promos ?? []).map((p) => (
              <article key={p.id} className="relative flex w-[82%] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-trebol-500 to-trebol-800 p-6 sm:w-80">
                <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-10 -bottom-12 size-48 opacity-15" aria-hidden>
                  <Emblema color="#fff" />
                </svg>
                <div className="relative">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-white/80 uppercase">
                    <BadgePercent className="size-4" /> Promoción{p.condition ? ` · ${p.condition === 'nuevo' ? 'nuevos' : 'seminuevos'}` : ''}
                  </p>
                  <h3 className="mt-3 text-2xl leading-tight font-extrabold">{p.title}</h3>
                  {p.body && <p className="mt-2 text-white/85">{p.body}</p>}
                </div>
                <div className="relative mt-6 flex items-center justify-between">
                  {p.until ? <span className="text-xs font-semibold text-white/80">Válido hasta el {hasta(p.until)}</span> : <span />}
                  {p.condition && (
                    <button onClick={() => poner({ tipo: p.condition ?? '' }, true)} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-bold text-trebol-800">
                      Ver autos
                    </button>
                  )}
                </div>
              </article>
            ))}
            {ofertas.map((c) => (
              <TarjetaAuto key={c.id} c={c} className="w-[82%] shrink-0 snap-start text-slate-900 sm:w-80" />
            ))}
          </div>
        </Seccion>
      )}

      {/* Todos los autos con filtros */}
      <Seccion
        id="autos"
        eyebrow="Inventario"
        titulo={hayFiltros ? `${filtrados.length} ${filtrados.length === 1 ? 'auto encontrado' : 'autos encontrados'}` : 'Todos nuestros autos'}
        accion={
          hayFiltros && (
            <button
              onClick={() => {
                setTexto('');
                poner({ tipo: '', carroceria: '', presupuesto: '', agencia: '', q: '' });
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300"
            >
              <X className="size-4" /> Quitar filtros
            </button>
          )
        }
      >
        <div className="mb-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-slate-200/70 p-1" role="tablist" aria-label="Nuevos o seminuevos">
              {(
                [
                  ['', 'Todos'],
                  ['nuevo', 'Nuevos'],
                  ['seminuevo', 'Seminuevos'],
                ] as const
              ).map(([v, n]) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={tipo === v}
                  onClick={() => poner({ tipo: v })}
                  className={`h-9 rounded-full px-4 text-sm font-bold transition ${tipo === v ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {n}
                </button>
              ))}
            </div>
            {q && (
              <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-950 pr-1.5 pl-4 text-sm font-semibold text-white">
                «{q}»
                <button
                  className="grid size-6 place-items-center rounded-full hover:bg-white/15"
                  aria-label="Quitar búsqueda"
                  onClick={() => {
                    setTexto('');
                    poner({ q: '' });
                  }}
                >
                  <X className="size-3.5" />
                </button>
              </span>
            )}
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
            <button onClick={() => poner({ carroceria: '' })} className={chip(!forma)}>
              Todos los tipos
            </button>
            {CARROCERIAS.map((t) => (
              <button key={t.valor} onClick={() => poner({ carroceria: forma === t.valor ? '' : t.valor })} className={chip(forma === t.valor)} aria-pressed={forma === t.valor}>
                <SiluetaCarroceria tipo={t.valor} className="h-3.5 w-auto" /> {t.nombre}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select className="h-11 rounded-xl border-0 bg-white px-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-200" value={presupuesto} onChange={(e) => poner({ presupuesto: e.target.value })} aria-label="Presupuesto">
              <option value="">Cualquier precio</option>
              {PRESUPUESTOS.map((p) => (
                <option key={p.valor} value={p.valor}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <select className="h-11 rounded-xl border-0 bg-white px-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-200" value={agencia} onChange={(e) => poner({ agencia: e.target.value })} aria-label="Agencia">
              <option value="">Todas las agencias</option>
              {(agencias ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <select className="h-11 rounded-xl border-0 bg-white px-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-200" value={orden} onChange={(e) => poner({ orden: e.target.value })} aria-label="Ordenar">
              {ORDENES.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && <MensajeError texto={error} reintentar={() => recargar()} />}
        {cargando && !todos ? (
          <Cargando texto="Cargando autos…" />
        ) : filtrados.length === 0 ? (
          <div className="rounded-3xl bg-white p-10 text-center ring-1 ring-slate-200">
            <Car className="mx-auto size-10 text-slate-300" />
            <p className="mt-3 text-lg font-extrabold">No encontramos autos con esos filtros</p>
            <p className="text-slate-600">Prueba con otro modelo, otro precio o todas las agencias.</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtrados.map((c) => (
              <TarjetaAuto key={c.id} c={c} />
            ))}
          </div>
        )}
      </Seccion>

      {/* Agencias */}
      <Seccion id="agencias" eyebrow="Visítanos" titulo="Nuestras agencias">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {(agencias ?? []).map((a) => (
            <article key={a.id} className="flex flex-col rounded-3xl bg-white p-5 ring-1 ring-slate-200">
              <span className="grid size-11 place-items-center rounded-2xl bg-slate-950 text-white">
                <MapPin className="size-5" />
              </span>
              <h3 className="mt-4 text-xl font-extrabold">{a.name}</h3>
              {a.address && <p className="text-sm text-slate-600">{a.address}</p>}
              {a.phone && <p className="text-sm text-slate-600">Tel. {a.phone}</p>}
              <button onClick={() => poner({ agencia: a.id }, true)} className="mt-3 text-left text-sm font-bold text-trebol-700 hover:underline">
                Ver sus {porAgencia(a.id)} autos →
              </button>
              {a.lat !== null && a.lng !== null && (
                <div className="mt-auto flex gap-2 pt-4">
                  <a href={enlaceComoLlegar({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-slate-950 px-3 py-2 text-sm font-bold text-white hover:bg-slate-800">
                    <Navigation className="size-4" /> Cómo llegar
                  </a>
                  <a href={enlaceWaze({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-full px-3 py-2 text-sm font-bold text-slate-700 ring-1 ring-slate-200 hover:ring-slate-300">
                    Waze
                  </a>
                </div>
              )}
            </article>
          ))}
        </div>
      </Seccion>

      {/* Auto a cuenta */}
      <section className="mx-auto max-w-7xl px-4 pb-16 md:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-marca-800 to-marca-950 p-8 text-white md:p-12">
          <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-16 -bottom-20 size-80 opacity-10" aria-hidden>
            <Emblema color="#fff" />
          </svg>
          <div className="relative max-w-xl">
            <Handshake className="size-10 text-oro-300" />
            <h2 className="mt-4 text-3xl leading-tight font-extrabold md:text-4xl">¿Tienes un auto para dar a cuenta?</h2>
            <p className="mt-2 text-white/75">Llévalo a cualquiera de nuestras agencias y pregunta por una valuación para usarlo como parte del pago de tu próximo auto.</p>
            <button onClick={() => irA('agencias')} className="mt-6 rounded-full bg-white px-5 py-3 font-bold text-marca-900 hover:bg-slate-100">
              Encuentra tu agencia
            </button>
          </div>
        </div>
      </section>
    </MarcoPublico>
  );
}

function Galeria({ c }: { c: CarroPublico }) {
  const fotos = c.fotos ?? [];
  const caja = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);
  const ir = (i: number) => {
    const n = Math.max(0, Math.min(fotos.length - 1, i));
    caja.current?.scrollTo({ left: n * caja.current.clientWidth, behavior: 'smooth' });
    setActual(n);
  };
  if (!fotos.length) {
    return (
      <div className="overflow-hidden rounded-[2rem] bg-white ring-1 ring-slate-200">
        <AutoIlustrado modelo={c.model} color={c.color} className="w-full" />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-[2rem] bg-slate-200">
        <div
          ref={caja}
          className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
          tabIndex={0}
          onScroll={(e) => setActual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          onKeyDown={(e) => (e.key === 'ArrowRight' ? ir(actual + 1) : e.key === 'ArrowLeft' ? ir(actual - 1) : null)}
          aria-label="Fotos del auto"
        >
          {fotos.map((f) => (
            <img key={f} src={urlFoto(f)} alt="" className="aspect-[16/10] w-full min-w-0 shrink-0 snap-center object-cover" />
          ))}
        </div>
        {fotos.length > 1 && (
          <>
            <button onClick={() => ir(actual - 1)} className="absolute top-1/2 left-3 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-lg" aria-label="Foto anterior">
              <ChevronLeft className="size-5" />
            </button>
            <button onClick={() => ir(actual + 1)} className="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-lg" aria-label="Foto siguiente">
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
              {actual + 1} / {fotos.length}
            </span>
          </>
        )}
      </div>
      {fotos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {fotos.map((f, i) => (
            <button key={f} onClick={() => ir(i)} className={`shrink-0 overflow-hidden rounded-xl ring-2 transition ${i === actual ? 'ring-slate-950' : 'ring-transparent opacity-70 hover:opacity-100'}`} aria-label={`Foto ${i + 1}`}>
              <img src={urlFoto(f)} alt="" className="h-16 w-24 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function FichaPublica() {
  const { id } = useParams();
  const { yo } = useSesion();
  const navegar = useNavigate();
  const [copiado, setCopiado] = useState(false);
  const { datos, error, cargando } = useDatos<{ disponible: boolean; carro?: CarroPublico }>(
    () => api<{ disponible: boolean; carro?: CarroPublico }>(`/publico/carros/${id}`).catch((e) => (e.status === 404 ? { disponible: false } : Promise.reject(e))),
    [id],
  );
  const { datos: todos } = useDatos(() => api<CarroPublico[]>('/publico/catalogo'), []);
  // Beta: el QR o el enlace traen los datos del auto (cada teléfono tiene sus propios datos)
  const { hash } = useLocation();
  const delEnlace = useMemo(() => (FICHA_EN_ENLACE && id ? fichaDelEnlace(hash, id) : null), [hash, id]);
  const { datos: agencias } = useDatos(() => (delEnlace ? api<AgenciaPublica[]>('/publico/agencias') : Promise.resolve([])), [!!delEnlace]);
  const local = datos?.disponible ? datos.carro : undefined;
  const carro: CarroPublico | undefined = delEnlace
    ? {
        ...delEnlace,
        // Fotos y descripción solo si este teléfono también tiene el auto; teléfono y ubicación, de la agencia registrada
        fotos: local?.fotos ?? [],
        cover_photo_id: local?.cover_photo_id ?? null,
        public_description: local?.public_description ?? null,
        agencia: delEnlace.agencia && { ...delEnlace.agencia, ...(agencias?.find((x) => x.id === delEnlace.agencia!.id) ?? {}) },
      }
    : local;

  if (!carro && cargando && !datos)
    return (
      <MarcoPublico>
        <div className="py-16">
          <Cargando texto="Cargando auto…" />
        </div>
      </MarcoPublico>
    );
  if (!carro && error)
    return (
      <MarcoPublico>
        <div className="mx-auto max-w-3xl px-4 py-12">
          <MensajeError texto={error} />
        </div>
      </MarcoPublico>
    );
  if (!carro) {
    return (
      <MarcoPublico>
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <Car className="mx-auto size-12 text-slate-300" />
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Este auto ya no está disponible</h1>
          <p className="mt-2 text-slate-600">Puede que ya se haya vendido o apartado. Tenemos más opciones esperándote.</p>
          <Link to={INICIO} className="mt-6 inline-flex rounded-full bg-slate-950 px-6 py-3 font-bold text-white hover:bg-slate-800">
            Ver todos los autos
          </Link>
        </div>
      </MarcoPublico>
    );
  }
  const c = carro;
  const a = c.agencia;
  const forma = carroceria(c.model);
  const similares = (todos ?? [])
    .filter((x) => x.id !== c.id)
    .sort((x, y) => Number(carroceria(y.model) === forma) - Number(carroceria(x.model) === forma) || Number(y.condition === c.condition) - Number(x.condition === c.condition))
    .slice(0, 3);
  const datosAuto: { icono: ReactNode; k: string; v: ReactNode }[] = [
    { icono: <CalendarDays className="size-5" />, k: 'Año', v: c.year },
    { icono: <Gauge className="size-5" />, k: 'Kilometraje', v: c.condition === 'nuevo' ? '0 km' : c.mileage !== null ? `${numero(c.mileage)} km` : null },
    { icono: <Settings2 className="size-5" />, k: 'Transmisión', v: c.transmission },
    {
      icono: <Palette className="size-5" />,
      k: 'Color',
      v: c.color && (
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-full ring-1 ring-slate-300" style={{ background: colorHex(c.color) }} /> {c.color}
        </span>
      ),
    },
    { icono: <Car className="size-5" />, k: 'Tipo', v: CARROCERIAS.find((x) => x.valor === forma)?.nombre },
    { icono: <Sparkles className="size-5" />, k: 'Condición', v: c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo' },
  ].filter((x) => x.v);
  const mensaje = `Hola, me interesa el ${c.brand} ${c.model} ${c.year ?? ''}${c.stock_number ? ` (referencia ${c.stock_number})` : ''} que vi en ${GRUPO.clientes}.`;

  async function compartir() {
    const url = enlaceAuto(c.id, c);
    if (navigator.share) {
      try {
        await navigator.share({ title: `${c.brand} ${c.model} ${c.year ?? ''}`, text: mensaje, url });
        return;
      } catch {
        /* canceló: se copia */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  }

  return (
    <MarcoPublico>
      <div className="mx-auto max-w-7xl px-4 pt-6 pb-14 md:px-8">
        <nav className="mb-5 flex items-center gap-2 text-sm text-slate-500" aria-label="Ruta">
          <button onClick={() => (window.history.length > 1 ? navegar(-1) : navegar(INICIO))} className="inline-flex items-center gap-1 font-semibold text-slate-800 hover:underline">
            <ArrowLeft className="size-4" /> Autos
          </button>
          <span>/</span>
          <span className="truncate">
            {c.brand} {c.model} {c.year}
          </span>
        </nav>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-8">
            <Galeria c={c} />
            <section>
              <h2 className="text-2xl font-extrabold tracking-tight">Características</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {datosAuto.map((d) => (
                  <div key={d.k} className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
                    <span className="text-slate-400">{d.icono}</span>
                    <dt className="mt-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">{d.k}</dt>
                    <dd className="text-[15px] font-bold text-slate-950">{d.v}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {c.public_description && (
              <section>
                <h2 className="text-2xl font-extrabold tracking-tight">Sobre este auto</h2>
                <p className="mt-3 text-[17px] leading-relaxed whitespace-pre-line text-slate-700">{c.public_description}</p>
              </section>
            )}
          </div>

          {/* Panel de precio */}
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            <section className="rounded-[2rem] bg-white p-6 shadow-[0_24px_48px_-24px_rgba(15,23,42,.35)] ring-1 ring-slate-200">
              <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">
                {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'} · {c.year} · {c.brand}
              </p>
              <h1 className="mt-1 text-3xl leading-tight font-extrabold tracking-tight text-slate-950">
                {c.model} {c.version && <span className="font-semibold text-slate-500">{c.version}</span>}
              </h1>
              <div className="mt-5 flex items-end justify-between gap-3">
                <Precio c={c} grande />
                <Ahorro c={c} />
              </div>
              {c.promo_text && (
                <p className="mt-4 flex items-start gap-2.5 rounded-2xl bg-oro-100 p-3.5 text-sm font-bold text-oro-700">
                  <Tag className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {c.promo_text}
                    {c.promo_until && <span className="block text-xs font-semibold opacity-80">Válido hasta el {hasta(c.promo_until)}</span>}
                  </span>
                </p>
              )}
              <div className="mt-5 grid gap-2">
                {a?.phone ? (
                  <>
                    <a
                      href={`https://wa.me/${telefonoWhatsApp(a.phone)}?text=${encodeURIComponent(mensaje)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-trebol-500 px-5 py-3.5 font-bold text-white shadow-lg shadow-trebol-500/25 hover:bg-trebol-600"
                    >
                      <MessageCircle className="size-5" /> Me interesa
                    </a>
                    <a href={`tel:${a.phone.replace(/\s/g, '')}`} className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-bold text-slate-800 ring-1 ring-slate-200 hover:ring-slate-300">
                      <Phone className="size-4" /> Llamar a {a.name}
                    </a>
                  </>
                ) : (
                  a?.lat != null &&
                  a.lng != null && (
                    <a
                      href={enlaceComoLlegar({ lat: a.lat, lng: a.lng })}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-trebol-500 px-5 py-3.5 font-bold text-white shadow-lg shadow-trebol-500/25 hover:bg-trebol-600"
                    >
                      <Navigation className="size-5" /> Ir a verlo a {a.name}
                    </a>
                  )
                )}
                {(!DEMO || WEB) && (
                  <button onClick={compartir} className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-bold text-slate-800 ring-1 ring-slate-200 hover:ring-slate-300">
                    <Share2 className="size-4" /> {copiado ? 'Enlace copiado' : 'Compartir'}
                  </button>
                )}
              </div>
              {c.stock_number && (
                <p className="mt-5 rounded-2xl bg-slate-50 p-3.5 text-sm text-slate-600">
                  Referencia <b className="font-mono text-slate-950">{c.stock_number}</b>
                  <span className="block text-xs text-slate-500">Muéstrala en la agencia para que te atiendan más rápido.</span>
                </p>
              )}
              {delEnlace && <p className="mt-3 text-xs text-slate-500">Datos tomados de la etiqueta del auto. Confirma precio y disponibilidad en la agencia.</p>}
            </section>

            {a && (
              <section className="rounded-[2rem] bg-noche p-6 text-white">
                <p className="text-xs font-bold tracking-widest text-white/50 uppercase">{c.en_camino ? 'Muy pronto en' : 'Velo en'}</p>
                <p className="mt-1 text-2xl font-extrabold">{a.name}</p>
                {a.address && <p className="text-sm text-white/65">{a.address}</p>}
                {a.lat !== null && a.lng !== null && (
                  <div className="mt-4 flex gap-2">
                    <a href={enlaceComoLlegar({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-3 py-2.5 text-sm font-bold text-slate-950 hover:bg-slate-100">
                      <Navigation className="size-4" /> Cómo llegar
                    </a>
                    <a href={enlaceWaze({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-full px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 hover:bg-white/10">
                      Waze
                    </a>
                  </div>
                )}
              </section>
            )}

            {SITIO_CLIENTES ? (
              <a href={rutaEquipo(`/carros/${c.id}`)} className="block text-center text-xs text-slate-500 hover:underline">
                ¿Trabajas en {GRUPO.nombre}? Ver la ficha interna en la app del equipo
              </a>
            ) : yo ? (
              <Link to={`/carros/${c.id}`} className="block text-center text-sm font-semibold text-marca-700 hover:underline">
                Ver la ficha interna (personal)
              </Link>
            ) : (
              <Link to={`/entrar?ir=/carros/${c.id}`} className="block text-center text-xs text-slate-500 hover:underline">
                ¿Trabajas en el grupo? Inicia sesión para ver la ficha interna
              </Link>
            )}
          </aside>
        </div>

        {similares.length > 0 && (
          <section className="mt-14">
            <h2 className="text-2xl font-extrabold tracking-tight md:text-3xl">También te pueden gustar</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similares.map((x) => (
                <TarjetaAuto key={x.id} c={x} />
              ))}
            </div>
          </section>
        )}
      </div>
    </MarcoPublico>
  );
}
