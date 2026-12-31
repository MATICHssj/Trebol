// Lo que ve quien escanea el código QR de un auto en la agencia: la información de ese auto y nada más.
// No pide cuenta, no enlaza a otros autos y no muestra placas, VIN, notas ni movimientos. Puede pedir una cita o que le llamen.
import { CalendarDays, Car, ChevronLeft, ChevronRight, CircleDollarSign, Gauge, MapPin, Palette, Settings2, Sparkles, Tag } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import type { CarroPublico } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { Logo } from '../componentes/Marca';
import { Cargando } from '../componentes/ui';
import { GRUPO } from '../grupo';
import { DEMO } from '../modo';
import { colorHex, numero, precio, useDatos } from '../util';
import { Solicitud } from './Solicitud';
import { AutoIlustrado, CARROCERIAS, carroceria } from './autos';

const FECHA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-fondo text-slate-900">
      <header className="pt-seguro bg-marca-900">
        <div className="mx-auto flex h-16 max-w-2xl items-center px-4">
          <Logo claro />
        </div>
      </header>
      <main className="mx-auto w-full max-w-2xl flex-1">{children}</main>
      <footer className="pb-seguro mx-auto w-full max-w-2xl px-4 py-6 text-center text-xs text-slate-500">
        {DEMO && <p className="mb-1 font-semibold text-slate-600">Página de demostración: el auto y el precio son de ejemplo.</p>}
        <p>{GRUPO.nombre}. Confirma precio y disponibilidad con un asesor.</p>
      </footer>
    </div>
  );
}

function Aviso({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <Marco>
      <div className="px-6 py-20 text-center">
        <Car className="mx-auto size-12 text-slate-300" aria-hidden />
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-balance">{titulo}</h1>
        <p className="mx-auto mt-2 max-w-sm text-slate-600">{texto}</p>
        {accion}
      </div>
    </Marco>
  );
}

function Galeria({ c }: { c: CarroPublico }) {
  const caja = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);
  const { fotos } = c;
  if (!fotos.length) return <AutoIlustrado modelo={c.model} color={c.color} className="w-full bg-white" />;
  const ir = (i: number) => {
    const n = Math.max(0, Math.min(fotos.length - 1, i));
    caja.current?.scrollTo({ left: n * caja.current.clientWidth, behavior: 'smooth' });
  };
  return (
    <div className="relative bg-slate-200">
      <div
        ref={caja}
        className="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        tabIndex={0}
        onScroll={(e) => setActual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        aria-label="Fotos del auto"
      >
        {fotos.map((f, i) => (
          <img key={f} src={urlFoto(f)} alt={`${c.brand} ${c.model}, foto ${i + 1}`} loading={i ? 'lazy' : 'eager'} className="aspect-[4/3] w-full min-w-0 shrink-0 snap-center object-cover" />
        ))}
      </div>
      {fotos.length > 1 && (
        <>
          <button onClick={() => ir(actual - 1)} disabled={actual === 0} className="absolute top-1/2 left-3 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow disabled:opacity-0" aria-label="Foto anterior">
            <ChevronLeft className="size-5" />
          </button>
          <button onClick={() => ir(actual + 1)} disabled={actual === fotos.length - 1} className="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow disabled:opacity-0" aria-label="Foto siguiente">
            <ChevronRight className="size-5" />
          </button>
          <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
            {actual + 1} / {fotos.length}
          </span>
        </>
      )}
    </div>
  );
}

function Precio({ c }: { c: CarroPublico }) {
  if (c.price === null)
    return (
      <p className="flex items-center gap-2 text-lg font-bold">
        <CircleDollarSign className="size-5 text-slate-400" aria-hidden /> Pregunta el precio a un asesor
      </p>
    );
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
      <span className="text-4xl leading-none font-extrabold tracking-tight tabular-nums">{precio(c.sale_price ?? c.price)}</span>
      {c.sale_price !== null && (
        <span className="text-sm text-slate-500">
          Antes <s className="tabular-nums">{precio(c.price)}</s>
        </span>
      )}
    </div>
  );
}

/** La ficha de un auto. `carro` viene dentro del enlace en la demo; si no, se pide al servidor con el id. */
export function FichaQR({ id, carro }: { id: string; carro?: CarroPublico }) {
  const { datos, error, recargar } = useDatos<{ carro: CarroPublico | null }>(
    () =>
      carro
        ? Promise.resolve({ carro })
        : api<{ carro: CarroPublico }>(`/publico/carros/${encodeURIComponent(id)}`).catch((e) => (e.status === 404 ? { carro: null } : Promise.reject(e))),
    [id],
  );
  if (!datos && error)
    return (
      <Aviso
        titulo="No se pudo cargar el auto"
        texto={error}
        accion={
          <button className="btn-primario mt-6" onClick={() => recargar()}>
            Intentar de nuevo
          </button>
        }
      />
    );
  if (!datos)
    return (
      <Marco>
        <Cargando texto="Cargando el auto…" />
      </Marco>
    );
  const c = datos.carro;
  if (!c) return <Aviso titulo="Este auto ya no está disponible" texto={`Puede que ya esté apartado o vendido. Pregunta a un asesor de ${GRUPO.nombre} por uno parecido.`} />;

  const datosAuto: { icono: ReactNode; k: string; v: ReactNode }[] = [
    { icono: <CalendarDays className="size-4" />, k: 'Año', v: c.year },
    { icono: <Gauge className="size-4" />, k: 'Kilometraje', v: c.condition === 'nuevo' ? '0 km' : c.mileage !== null ? `${numero(c.mileage)} km` : null },
    { icono: <Settings2 className="size-4" />, k: 'Transmisión', v: c.transmission },
    {
      icono: <Palette className="size-4" />,
      k: 'Color',
      v: c.color && (
        <span className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-full ring-1 ring-slate-300" style={{ background: colorHex(c.color) }} aria-hidden /> {c.color}
        </span>
      ),
    },
    { icono: <Car className="size-4" />, k: 'Tipo', v: CARROCERIAS.find((x) => x.valor === carroceria(c.model))?.nombre },
    { icono: <Sparkles className="size-4" />, k: 'Condición', v: c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo' },
  ].filter((x) => x.v);

  return (
    <Marco>
      <Galeria c={c} />
      <div className="space-y-6 px-4 pt-5">
        <section>
          <p className="text-sm font-semibold text-marca-700">
            {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
            {c.year ? ` · ${c.year}` : ''}
          </p>
          <h1 className="mt-0.5 text-3xl leading-tight font-extrabold tracking-tight text-balance">
            {c.brand} {c.model}
          </h1>
          {c.version && <p className="text-lg text-slate-600">{c.version}</p>}
          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <Precio c={c} />
            {(c.pide.cita || c.pide.info) && (
              <a href="#cita" className="btn-primario px-5 py-3" onClick={(e) => (e.preventDefault(), document.getElementById('cita')?.scrollIntoView({ behavior: 'smooth' }))}>
                {c.pide.cita ? 'Agendar cita' : 'Quiero que me llamen'}
              </a>
            )}
          </div>
          {c.promo_text && (
            <p className="mt-4 flex items-start gap-2.5 rounded-2xl bg-oro-100 px-3.5 py-3 text-sm font-bold text-oro-700">
              <Tag className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {c.promo_text}
                {c.promo_until && <span className="block text-xs font-semibold">Válido hasta el {FECHA.format(new Date(`${c.promo_until}T12:00:00Z`))}</span>}
              </span>
            </p>
          )}
        </section>

        <section className="tarjeta px-4">
          <h2 className="sr-only">Características</h2>
          <dl className="divide-y divide-slate-100">
            {datosAuto.map((d) => (
              <div key={d.k} className="flex items-center gap-3 py-3">
                <span className="text-marca-600" aria-hidden>
                  {d.icono}
                </span>
                <dt className="text-sm text-slate-600">{d.k}</dt>
                <dd className="ml-auto text-right font-bold">{d.v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {c.public_description && (
          <section>
            <h2 className="text-lg font-extrabold tracking-tight">Sobre este auto</h2>
            <p className="mt-1.5 leading-relaxed whitespace-pre-line text-slate-700">{c.public_description}</p>
          </section>
        )}

        <Solicitud c={c} soloEjemplo={!!carro} />

        <section className="rounded-2xl bg-marca-900 p-4 text-white">
          {c.agencia && (
            <p className="flex items-center gap-2 text-sm text-white/80">
              <MapPin className="size-4 shrink-0 text-oro-300" aria-hidden /> {c.agencia}
            </p>
          )}
          <p className="mt-1 font-bold">¿Ya estás aquí? Acércate a un asesor{c.stock_number ? ' y dale esta referencia:' : '.'}</p>
          {c.stock_number && <p className="mt-2 font-mono text-2xl font-extrabold tracking-wide">{c.stock_number}</p>}
        </section>
      </div>
    </Marco>
  );
}
