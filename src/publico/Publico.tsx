import { ArrowLeft, ChevronLeft, ChevronRight, Copy, MapPin, MessageCircle, Navigation, Phone, Search, Tag } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { enlaceComoLlegar, enlaceWaze } from '../../shared/mapas';
import type { CarroPublico, Promocion } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { HojasTrebol, Logo } from '../componentes/Marca';
import { Cargando, FotoCarro, MensajeError, Vacio } from '../componentes/ui';
import { DEMO, rutaClientes, rutaEquipo, SITIO_CLIENTES, WEB } from '../modo';
import { useSesion } from '../sesion';
import { numero, precio, useDatos, useDebounce } from '../util';

/** Enlace público (para compartir o para un QR): va al catálogo de Trébol Agencias. La demo como artefacto no tiene dirección propia. */
export function enlacePublico(ruta: string) {
  if (DEMO && !WEB) return `https://trebol.app${ruta}`;
  if (WEB) return `${window.location.origin}${rutaClientes(ruta)}`;
  return `${window.location.origin}${ruta}`;
}

const FECHA_CORTA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const hasta = (f: string) => FECHA_CORTA.format(new Date(`${f}T12:00:00Z`));

function telefonoWhatsApp(tel: string) {
  const d = tel.replace(/\D/g, '');
  return d.length === 10 ? `52${d}` : d;
}

function MarcoPublico({ children }: { children: ReactNode }) {
  const { yo } = useSesion();
  return (
    <div className="min-h-dvh bg-fondo">
      {yo && SITIO_CLIENTES && (
        <div className="flex items-center justify-between gap-3 bg-marca-950 px-4 py-2 text-[13px] text-white">
          <span>
            Entraste como <b>{yo.name}</b> en la app del equipo
          </span>
          <a href={rutaEquipo('/')} className="font-semibold underline-offset-2 hover:underline">
            Ir a la app del equipo
          </a>
        </div>
      )}
      {yo && !SITIO_CLIENTES && (
        <div className="flex items-center justify-between gap-3 bg-marca-950 px-4 py-2 text-[13px] text-white">
          <span>
            Estás viendo lo que ve un <b>cliente</b>
            {WEB && (
              <>
                {' · '}
                <a href={rutaClientes('/')} target="_blank" rel="noopener" className="font-semibold underline-offset-2 hover:underline">
                  Abrir Trébol Agencias
                </a>
              </>
            )}
          </span>
          <Link to="/" className="font-semibold underline-offset-2 hover:underline">
            Volver a la app
          </Link>
        </div>
      )}
      <header className="pt-seguro relative overflow-hidden bg-marca-800">
        <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -top-16 -right-10 size-64 opacity-10" aria-hidden>
          <HojasTrebol color="#fff" />
        </svg>
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 md:px-8">
          <Link to={SITIO_CLIENTES ? '/' : '/catalogo'} aria-label="Ir al catálogo">
            <Logo claro nombre="Trébol Agencias" lema="Autos nuevos y seminuevos · Grupo Trébol" />
          </Link>
        </div>
      </header>
      {DEMO && (
        <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900">
          {WEB ? 'Versión beta: autos, precios y promociones de ejemplo.' : 'Demostración: autos, precios y promociones de ejemplo.'}
        </p>
      )}
      <main className="mx-auto w-full max-w-6xl px-4 py-5 md:px-8 md:py-8">{children}</main>
      <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
        <b className="block text-slate-700">Trébol Agencias · Grupo Trébol</b>
        Precios en pesos mexicanos, sujetos a cambio sin previo aviso. Pregunta por la referencia del auto en la agencia.
        {SITIO_CLIENTES ? (
          <a href={rutaEquipo('/')} className="mt-3 block font-semibold text-slate-600 hover:underline">
            ¿Trabajas en Grupo Trébol? Entra a la app del equipo
          </a>
        ) : (
          !yo && (
            <Link to="/entrar" className="mt-3 block font-semibold text-slate-600 hover:underline">
              Acceso para personal
            </Link>
          )
        )}
      </footer>
    </div>
  );
}

function Precio({ c, grande }: { c: CarroPublico; grande?: boolean }) {
  if (c.price === null) return <span className="font-semibold text-slate-600">Pregunta el precio</span>;
  const oferta = c.sale_price !== null;
  return (
    <div className="leading-tight">
      {oferta && (
        <div className={`text-slate-400 line-through ${grande ? 'text-base' : 'text-xs'}`}>
          {precio(c.price)}
        </div>
      )}
      <div className={`font-extrabold tabular-nums ${oferta ? 'text-trebol-700' : 'text-slate-900'} ${grande ? 'text-3xl' : 'text-lg'}`}>
        {precio(oferta ? c.sale_price : c.price)}
      </div>
      {oferta && grande && <div className="mt-0.5 text-sm font-semibold text-trebol-700">Ahorras {precio(c.price - c.sale_price!)}</div>}
    </div>
  );
}

function TarjetaPublica({ c }: { c: CarroPublico }) {
  return (
    <Link to={`/catalogo/${c.id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative">
        <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="aspect-[16/10] w-full" />
        <span className={`absolute top-2.5 left-2.5 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${c.condition === 'nuevo' ? 'bg-marca-700 text-white' : 'bg-slate-800 text-white'}`}>
          {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
        </span>
        {(c.promo_text || c.sale_price !== null) && (
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-trebol-500 px-2.5 py-1 text-xs font-bold text-white shadow">
            <Tag className="size-3.5" /> {c.promo_text ?? 'Oferta'}
          </span>
        )}
      </div>
      <div className="space-y-2 p-4">
        <div>
          <h3 className="text-lg leading-tight font-bold text-slate-900">
            {c.brand} {c.model} <span className="font-semibold text-slate-500">{c.year}</span>
          </h3>
          <p className="text-sm text-slate-600">{[c.version, c.mileage !== null ? `${numero(c.mileage)} km` : null, c.transmission].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex items-end justify-between gap-2">
          <Precio c={c} />
          {c.agencia && (
            <span className="flex items-center gap-1 text-right text-xs text-slate-600">
              <MapPin className="size-3.5 shrink-0 text-marca-600" />
              {c.en_camino ? `Pronto en ${c.agencia.name}` : c.agencia.name}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export function Catalogo() {
  const [tipo, setTipo] = useState<'' | 'nuevo' | 'seminuevo'>('');
  const [agencia, setAgencia] = useState('');
  const [orden, setOrden] = useState('');
  const [q, setQ] = useState('');
  const qd = useDebounce(q, 250);
  const { datos: agencias } = useDatos(() => api<{ id: string; name: string }[]>('/publico/agencias'), []);
  const { datos: promos } = useDatos(() => api<Promocion[]>('/publico/promociones'), []);
  const { datos, error, cargando, recargar } = useDatos(
    () => api<CarroPublico[]>(`/publico/catalogo?${new URLSearchParams({ tipo, agencia, orden, q: qd })}`),
    [tipo, agencia, orden, qd],
  );
  const promosVisibles = (promos ?? []).filter((p) => !tipo || !p.condition || p.condition === tipo);

  return (
    <MarcoPublico>
      <div className="mb-5">
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight text-slate-900 md:text-4xl">Encuentra tu próximo auto</h1>
        <p className="mt-1 text-slate-600">Autos nuevos y seminuevos disponibles en nuestras agencias.</p>
      </div>

      {promosVisibles.length > 0 && (
        <div className="-mx-4 mb-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
          {promosVisibles.map((p) => (
            <article key={p.id} className="relative w-[85%] shrink-0 snap-start overflow-hidden rounded-2xl bg-gradient-to-br from-trebol-600 to-trebol-800 p-4 text-white sm:w-96">
              <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-6 -bottom-8 size-28 opacity-15" aria-hidden>
                <HojasTrebol color="#fff" />
              </svg>
              <p className="text-[11px] font-bold tracking-wide text-white/80 uppercase">
                Promoción{p.condition ? ` · ${p.condition === 'nuevo' ? 'nuevos' : 'seminuevos'}` : ''}
              </p>
              <h2 className="mt-1 text-lg leading-snug font-extrabold">{p.title}</h2>
              {p.body && <p className="mt-1 text-sm text-white/90">{p.body}</p>}
              {p.until && <p className="mt-2 text-xs font-semibold text-white/80">Válido hasta el {hasta(p.until)}</p>}
            </article>
          ))}
        </div>
      )}

      <div className="mb-5 space-y-2.5">
        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1 md:max-w-md">
          {(
            [
              ['', 'Todos'],
              ['nuevo', 'Nuevos'],
              ['seminuevo', 'Seminuevos'],
            ] as const
          ).map(([v, n]) => (
            <button
              key={v}
              onClick={() => setTipo(v)}
              aria-pressed={tipo === v}
              className={`h-10 rounded-xl text-[15px] font-semibold transition ${tipo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600'}`}
            >
              {n}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_210px_190px]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input type="search" className="entrada h-11 pl-9" placeholder="Modelo, color, año…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en el catálogo" />
          </div>
          <select className="entrada h-11 py-0" value={agencia} onChange={(e) => setAgencia(e.target.value)} aria-label="Agencia">
            <option value="">Todas las agencias</option>
            {(agencias ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="entrada h-11 py-0" value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar">
            <option value="">Por modelo</option>
            <option value="precio">Menor precio</option>
            <option value="precio-desc">Mayor precio</option>
          </select>
        </div>
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : datos && datos.length === 0 ? (
        <Vacio icono={<Search className="size-7" />} titulo="No encontramos autos con esa búsqueda" texto="Prueba con otro modelo o quita los filtros." />
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-500">{datos?.length} autos disponibles</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {datos?.map((c) => (
              <TarjetaPublica key={c.id} c={c} />
            ))}
          </div>
        </>
      )}
    </MarcoPublico>
  );
}

function Galeria({ fotos, color }: { fotos: string[]; color: string | null }) {
  const caja = useRef<HTMLDivElement>(null);
  const mover = (d: number) => caja.current?.scrollBy({ left: d * caja.current.clientWidth, behavior: 'smooth' });
  if (!fotos.length) return <FotoCarro fotoId={null} color={color} className="aspect-[16/10] w-full rounded-3xl" />;
  return (
    <div className="relative">
      <div
        ref={caja}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-3xl [scrollbar-width:none]"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'ArrowRight' ? mover(1) : e.key === 'ArrowLeft' ? mover(-1) : null)}
        aria-label="Fotos del auto"
      >
        {fotos.map((f) => (
          <img key={f} src={urlFoto(f)} alt="" className="aspect-[16/10] w-full min-w-0 shrink-0 snap-center bg-slate-200 object-cover" />
        ))}
      </div>
      {fotos.length > 1 && (
        <>
          <button onClick={() => mover(-1)} className="absolute top-1/2 left-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 shadow" aria-label="Foto anterior">
            <ChevronLeft className="size-5" />
          </button>
          <button onClick={() => mover(1)} className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 shadow" aria-label="Foto siguiente">
            <ChevronRight className="size-5" />
          </button>
        </>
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

  if (cargando && !datos) return <MarcoPublico><Cargando /></MarcoPublico>;
  if (error) return <MarcoPublico><MensajeError texto={error} /></MarcoPublico>;
  if (!datos?.disponible || !datos.carro) {
    return (
      <MarcoPublico>
        <Vacio icono={<Tag className="size-7" />} titulo="Este auto ya no está disponible" texto="Puede que ya se haya vendido. Mira los demás autos del catálogo.">
          <Link to="/catalogo" className="btn-primario">
            Ver catálogo
          </Link>
        </Vacio>
      </MarcoPublico>
    );
  }
  const c = datos.carro;
  const a = c.agencia;
  const datosAuto: [string, string | null][] = [
    ['Año', c.year ? String(c.year) : null],
    ['Tipo', c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'],
    ['Kilometraje', c.mileage !== null ? `${numero(c.mileage)} km` : null],
    ['Transmisión', c.transmission],
    ['Color', c.color],
    ['Versión', c.version],
  ];

  const bloquePrecio = (
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${c.condition === 'nuevo' ? 'bg-marca-700 text-white' : 'bg-slate-800 text-white'}`}>
          {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
        </span>
        <h1 className="mt-2 text-2xl leading-tight font-extrabold text-slate-900">
          {c.brand} {c.model} {c.year}
        </h1>
        {c.version && <p className="text-slate-600">{c.version}</p>}
        <div className="mt-4">
          <Precio c={c} grande />
        </div>
        {c.promo_text && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-trebol-50 p-3 text-sm font-semibold text-trebol-800 ring-1 ring-trebol-200">
            <Tag className="mt-0.5 size-4 shrink-0" />
            <span>
              {c.promo_text}
              {c.promo_until && <span className="block text-xs font-medium text-trebol-700">Válido hasta el {hasta(c.promo_until)}</span>}
            </span>
          </p>
        )}
        {c.stock_number && (
          <p className="mt-3 text-sm text-slate-600">
            Referencia: <b className="font-mono text-slate-900">{c.stock_number}</b>
            <span className="block text-xs text-slate-500">Muéstrala en la agencia para que te atiendan más rápido.</span>
          </p>
        )}
      </section>
  );

  async function copiar() {
    try {
      await navigator.clipboard.writeText(enlacePublico(`/catalogo/${c.id}`));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sin portapapeles */
    }
  }

  return (
    <MarcoPublico>
      <button onClick={() => (window.history.length > 1 ? navegar(-1) : navegar('/catalogo'))} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-marca-700">
        <ArrowLeft className="size-4" /> Catálogo
      </button>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <Galeria fotos={c.fotos ?? []} color={c.color} />
          <div className="lg:hidden">{bloquePrecio}</div>
          {c.public_description && (
            <section>
              <h2 className="mb-1 text-lg font-bold text-slate-900">Sobre este auto</h2>
              <p className="whitespace-pre-line text-slate-700">{c.public_description}</p>
            </section>
          )}
          <section>
            <h2 className="mb-2 text-lg font-bold text-slate-900">Características</h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {datosAuto
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                    <dt className="text-xs text-slate-500">{k}</dt>
                    <dd className="font-semibold text-slate-900">{v}</dd>
                  </div>
                ))}
            </dl>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div className="hidden lg:block">{bloquePrecio}</div>

          {a && (
            <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-sm font-semibold text-slate-500">{c.en_camino ? 'Muy pronto en' : 'Velo en'}</h2>
              <p className="text-xl font-bold text-slate-900">{a.name}</p>
              {a.address && <p className="text-sm text-slate-600">{a.address}</p>}
              <div className="mt-3 grid gap-2">
                {a.lat !== null && a.lng !== null && (
                  <div className="grid grid-cols-2 gap-2">
                    <a href={enlaceComoLlegar({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="btn-primario">
                      <Navigation className="size-4" /> Cómo llegar
                    </a>
                    <a href={enlaceWaze({ lat: a.lat, lng: a.lng })} target="_blank" rel="noreferrer" className="btn-secundario">
                      Waze
                    </a>
                  </div>
                )}
                {a.phone && (
                  <div className="grid grid-cols-2 gap-2">
                    <a href={`tel:${a.phone.replace(/\s/g, '')}`} className="btn-secundario">
                      <Phone className="size-4" /> Llamar
                    </a>
                    <a
                      href={`https://wa.me/${telefonoWhatsApp(a.phone)}?text=${encodeURIComponent(`Hola, me interesa el ${c.brand} ${c.model} ${c.year ?? ''} (referencia ${c.stock_number ?? c.id}).`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn bg-trebol-500 text-white hover:bg-trebol-600"
                    >
                      <MessageCircle className="size-4" /> WhatsApp
                    </a>
                  </div>
                )}
                {a.phone && <p className="text-center text-xs text-slate-500">Tel. {a.phone}</p>}
              </div>
            </section>
          )}

          {(!DEMO || WEB) && (
            <button onClick={copiar} className="btn-secundario w-full">
              <Copy className="size-4" /> {copiado ? 'Enlace copiado' : 'Copiar enlace para compartir'}
            </button>
          )}
          {SITIO_CLIENTES ? (
            <a href={rutaEquipo(`/carros/${c.id}`)} className="block text-center text-xs text-slate-500 hover:underline">
              ¿Trabajas en Grupo Trébol? Ver la ficha interna en la app del equipo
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
    </MarcoPublico>
  );
}
