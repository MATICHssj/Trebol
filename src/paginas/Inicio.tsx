import { ArrowRight, ArrowRightLeft, CarFront, ChevronRight, CircleAlert, Clock, History, ListChecks, MapPin, Plus, Truck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { HORAS_DEMORA, motivoNoConfirmar } from '../../shared/reglas';
import type { Carro, Condicion, Conteo, Evento } from '../../shared/tipos';
import { api } from '../api';
import { Emblema } from '../componentes/Marca';
import { FotoCarro, InsigniaCondicion, InsigniaEstado, Cargando, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useApartado } from '../espacio';
import { useSesion } from '../sesion';
import { diasDesde, esMia, hace, horasDesde, precio, tituloCarro, useDatos } from '../util';
import { TarjetaCarro } from './Buscar';
import { DeGuardiaHoy } from './Guardias';
import { Resumen } from './Resumen';
import { BotonesLlegar } from './Ubicaciones';

interface DatosApartado {
  agencia: { id: string; name: string; kind: string; address: string | null; lat: number | null; lng: number | null };
  conteos: { aqui: number; disponibles: number; apartados: number; nuevos: number; seminuevos: number; fuera: number; ajenos: number; llegando: number; saliendo: number };
  aqui: Carro[];
  fuera: Carro[];
  ajenos: Carro[];
  llegando: Carro[];
  saliendo: Carro[];
  actividad: (Evento & { car_id: string; car_label: string })[];
}

const PESTANAS: { valor: '' | Condicion; nombre: string }[] = [
  { valor: '', nombre: 'Todo' },
  { valor: 'nuevo', nombre: 'Nuevos' },
  { valor: 'seminuevo', nombre: 'Seminuevos' },
];

/** Selector de apartado: General o cada agencia, y Todo / Nuevos / Seminuevos. */
function Selector() {
  const { yo } = useSesion();
  const { agencia, tipo, cambiar } = useApartado();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  // La agencia de la persona va primero, después de General.
  const mia = (id: string) => esMia(yo, id, agencias.length);
  const ordenadas = [...agencias].sort((a, b) => Number(mia(b.id)) - Number(mia(a.id)));
  const opciones = [{ id: 'general', name: 'General' }, ...ordenadas];
  return (
    <div className="space-y-3">
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:px-0" role="tablist" aria-label="Apartado">
        {opciones.map((a) => {
          const activa = agencia === a.id;
          return (
            <button
              key={a.id}
              role="tab"
              aria-selected={activa}
              onClick={() => cambiar({ agencia: a.id })}
              className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition ${
                activa ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {a.id === 'general' ? (
                <svg viewBox="-40 -40 80 80" className="size-4" aria-hidden>
                  <Emblema />
                </svg>
              ) : null}
              {a.name}
              {mia(a.id) && <span className={`text-[10px] font-bold uppercase ${activa ? 'text-exito-300' : 'text-exito-600'}`}>· mía</span>}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1" role="tablist" aria-label="Nuevos o seminuevos">
        {PESTANAS.map((p) => (
          <button
            key={p.valor}
            role="tab"
            aria-selected={tipo === p.valor}
            onClick={() => cambiar({ tipo: p.valor })}
            className={`h-10 rounded-xl text-[15px] font-semibold transition ${tipo === p.valor ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {p.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}

function Seccion({ titulo, icono, n, children, color = 'text-slate-900', mas }: { titulo: string; icono: ReactNode; n?: number; children: ReactNode; color?: string; mas?: ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className={`flex items-center gap-2 font-bold ${color}`}>
          {icono} {titulo} {n !== undefined && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums">{n}</span>}
        </h2>
        {mas}
      </div>
      {children}
    </section>
  );
}

/** Renglón compacto de un carro con una línea que explica dónde está o a dónde va. */
function Renglon({ c, detalle, destacar }: { c: Carro; detalle: ReactNode; destacar?: ReactNode }) {
  return (
    <li>
      <Link to={`/carros/${c.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
        <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-12 w-16 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold text-slate-900">{tituloCarro(c)}</span>
            <InsigniaCondicion condicion={c.condition} />
          </div>
          <div className="truncate text-[13px] text-slate-600">{detalle}</div>
        </div>
        {destacar}
        <ChevronRight className="size-4 shrink-0 text-slate-400" />
      </Link>
    </li>
  );
}

function dondeEsta(c: Carro): ReactNode {
  if (c.transito) {
    return (
      <span className="text-violet-800">
        En camino a <b>{c.transito.to_agency_name}</b> · {c.transito.driver_name ?? 'alguien'} · {hace(c.transito.started_at)}
      </span>
    );
  }
  if (c.agency_kind === 'taller') {
    return (
      <span className="text-orange-800">
        En taller: <b>{c.agency_name}</b>
      </span>
    );
  }
  return (
    <span>
      Está en <b>{c.agency_name ?? '—'}</b>
    </span>
  );
}

function ApartadoAgencia({ id, tipo }: { id: string; tipo: '' | Condicion }) {
  const { yo, puede, usa } = useSesion();
  const { datos: d, error, cargando, recargar } = useDatos(
    () => api<DatosApartado>(`/espacio?agencia=${id}${tipo ? `&tipo=${tipo}` : ''}`),
    [id, tipo],
    20_000,
  );
  const conteos = useDatos(() => api<Conteo[]>(`/conteos?agencia=${id}`), [id]);
  const ultimo = conteos.datos?.[0];
  if (cargando && !d) return <Cargando />;
  if (error && !d) return <MensajeError texto={error} reintentar={() => recargar()} />;
  if (!d) return null;
  const a = d.agencia;
  const k = d.conteos;
  const qt = tipo ? `&tipo=${tipo}` : '';
  const queVe = tipo === 'nuevo' ? 'nuevos' : tipo === 'seminuevo' ? 'seminuevos' : 'carros';

  const cifras = [
    { n: k.aqui, t: `En piso`, c: 'text-white', a: `/buscar?agencia=${a.id}${qt}` },
    { n: k.disponibles, t: 'Disponibles', c: 'text-exito-300', a: `/buscar?agencia=${a.id}&estado=disponible${qt}` },
    { n: k.apartados, t: 'Apartados', c: 'text-amber-300', a: `/buscar?agencia=${a.id}&estado=apartado${qt}` },
    { n: k.fuera, t: 'Nuestros fuera', c: 'text-orange-300', a: `/buscar?de=${a.id}&ubicacion=fuera&estado=todos${qt}` },
    { n: k.llegando, t: 'Llegando', c: 'text-violet-300', a: `#llegando` },
  ];

  const porConfirmar = d.llegando.filter((c) => c.transito && yo && !motivoNoConfirmar(yo, { ...c.transito, to_agency_kind: c.transito.to_agency_kind }));
  const nuevos = d.aqui.filter((c) => c.condition === 'nuevo');
  const seminuevos = d.aqui.filter((c) => c.condition === 'seminuevo');

  return (
    <div className="space-y-6">
      {/* Encabezado de la agencia */}
      <section className="relative overflow-hidden rounded-3xl bg-marca-800 p-5 text-white">
        <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -top-10 -right-10 size-52 opacity-10" aria-hidden>
          <Emblema color="#fff" />
        </svg>
        <div className="relative">
          <p className="text-xs font-semibold tracking-wide text-white/70 uppercase">{a.kind === 'bodega' ? 'Bodega' : 'Agencia'}</p>
          <h1 className="text-2xl leading-tight font-extrabold md:text-3xl">{a.name}</h1>
          {a.address && (
            <p className="mt-0.5 flex items-center gap-1 text-sm text-white/80">
              <MapPin className="size-3.5" /> {a.address}
            </p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {cifras.map((x) =>
              x.a.startsWith('#') ? (
                <a key={x.t} href={x.a} className="rounded-2xl bg-white/10 p-2.5 hover:bg-white/15">
                  <div className={`text-2xl font-extrabold tabular-nums ${x.c}`}>{x.n}</div>
                  <div className="text-xs text-white/75">{x.t}</div>
                </a>
              ) : (
                <Link key={x.t} to={x.a} className="rounded-2xl bg-white/10 p-2.5 hover:bg-white/15">
                  <div className={`text-2xl font-extrabold tabular-nums ${x.c}`}>{x.n}</div>
                  <div className="text-xs text-white/75">{x.t}</div>
                </Link>
              ),
            )}
          </div>
          {a.lat !== null && (
            <div className="mt-3 flex flex-wrap gap-2 [&_a]:border-white/30 [&_a]:bg-white/10 [&_a]:text-white [&_a:hover]:bg-white/20 [&_svg]:text-white">
              <BotonesLlegar lugar={a} chico />
            </div>
          )}
        </div>
      </section>

      {usa('guardias') && <DeGuardiaHoy agencia={a.id} nombre={a.name} enlace />}
      {/* Conteo de patio y registro de la agencia */}
      <div className="grid gap-2 sm:grid-cols-2">
        <Link
          to={puede('carros.mover') ? `/conteo/${a.id}` : `/actividad?tipo=conteos&agencia=${a.id}`}
          className={`flex min-w-0 items-center gap-3 rounded-2xl p-3.5 ring-1 transition hover:shadow-sm ${
            !ultimo || diasDesde(ultimo.created_at) >= 7 ? 'bg-sky-50 ring-sky-200' : 'bg-white ring-slate-200'
          }`}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-600 text-white">
            <ListChecks className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <b className="block text-slate-900">{puede('carros.mover') ? 'Pasar lista en el patio' : 'Conteos de patio'}</b>
            <span className="block truncate text-slate-600">
              {ultimo
                ? `Último: ${hace(ultimo.created_at)} · ${ultimo.found} de ${ultimo.expected}${ultimo.missing ? ` · faltaron ${ultimo.missing}` : ''}`
                : 'Todavía no se ha hecho ningún conteo aquí'}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-slate-400" />
        </Link>
        <Link to={`/actividad?agencia=${a.id}`} className="flex min-w-0 items-center gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-slate-200 transition hover:shadow-sm">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-700 text-white">
            <History className="size-5" />
          </span>
          <span className="min-w-0 flex-1 text-sm">
            <b className="block text-slate-900">Registro de {a.name}</b>
            <span className="block truncate text-slate-600">Altas, bajas, traslados y cambios, con filtros y Excel</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-slate-400" />
        </Link>
      </div>

      {porConfirmar.length > 0 && (
        <Link to={`/carros/${porConfirmar[0].id}`} className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3.5 text-sm text-violet-900">
          <Truck className="size-5 shrink-0" />
          <span className="flex-1">
            <b>{porConfirmar.length}</b> {porConfirmar.length === 1 ? 'carro viene' : 'carros vienen'} hacia {a.name}. Cuando {porConfirmar.length === 1 ? 'llegue' : 'lleguen'},
            confirma la llegada.
          </span>
          <ArrowRight className="size-4" />
        </Link>
      )}

      {d.llegando.length > 0 && (
        <div id="llegando">
          <Seccion titulo={`Llegando a ${a.name}`} icono={<Truck className="size-4 text-violet-600" />} n={d.llegando.length} color="text-violet-900">
            <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
              {d.llegando.map((c) => {
                const t = c.transito!;
                const tarde = horasDesde(t.started_at) > HORAS_DEMORA;
                return (
                  <Renglon
                    key={c.id}
                    c={c}
                    detalle={
                      <>
                        De {t.from_agency_name ?? '—'} · lo trae {t.driver_name ?? 'alguien'}
                        {t.transfer && <b className="text-violet-700"> · traspaso</b>}
                      </>
                    }
                    destacar={
                      <span className={`flex shrink-0 items-center gap-1 text-xs ${tarde ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>
                        <Clock className="size-3.5" /> {hace(t.started_at)}
                      </span>
                    }
                  />
                );
              })}
            </ul>
          </Seccion>
        </div>
      )}

      {d.fuera.length > 0 && (
        <Seccion
          titulo="Nuestros carros fuera de la agencia"
          icono={<CircleAlert className="size-4 text-orange-600" />}
          n={d.fuera.length}
          color="text-orange-900"
          mas={
            <Link to={`/buscar?de=${a.id}&ubicacion=fuera&estado=todos${qt}`} className="text-sm font-semibold text-marca-700 hover:underline">
              Ver todos
            </Link>
          }
        >
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {d.fuera.map((c) => (
              <Renglon key={c.id} c={c} detalle={dondeEsta(c)} destacar={<InsigniaEstado estado={c.status} />} />
            ))}
          </ul>
        </Seccion>
      )}

      {d.ajenos.length > 0 && (
        <Seccion titulo="De otras agencias que están aquí" icono={<ArrowRightLeft className="size-4 text-slate-500" />} n={d.ajenos.length}>
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {d.ajenos.map((c) => (
              <Renglon
                key={c.id}
                c={c}
                detalle={
                  <>
                    Es de <b>{c.home_agency_name ?? '—'}</b> · {c.price !== null ? precio(c.price) : 'sin precio'}
                  </>
                }
                destacar={<InsigniaEstado estado={c.status} />}
              />
            ))}
          </ul>
        </Seccion>
      )}

      {/* En piso, separado en nuevos y seminuevos */}
      {d.aqui.length === 0 ? (
        <Vacio icono={<CarFront className="size-7" />} titulo={`No hay ${queVe} en ${a.name}`} texto="Cuando lleguen o se den de alta aparecerán aquí." />
      ) : (
        [
          { lista: nuevos, titulo: `Nuevos en ${a.name}`, t: 'nuevo' as const },
          { lista: seminuevos, titulo: `Seminuevos en ${a.name}`, t: 'seminuevo' as const },
        ]
          .filter((g) => g.lista.length && (!tipo || tipo === g.t))
          .map((g) => (
            <Seccion
              key={g.t}
              titulo={g.titulo}
              icono={<InsigniaCondicion condicion={g.t} />}
              n={g.lista.length}
              mas={
                <Link to={`/buscar?agencia=${a.id}&tipo=${g.t}`} className="text-sm font-semibold text-marca-700 hover:underline">
                  Buscar aquí
                </Link>
              }
            >
              <div className="grid gap-2.5 lg:grid-cols-2">
                {g.lista.map((c) => (
                  <TarjetaCarro key={c.id} carro={c} />
                ))}
              </div>
            </Seccion>
          ))
      )}

      {d.saliendo.length > 0 && (
        <Seccion titulo={`Salieron de ${a.name}`} icono={<ArrowRight className="size-4 text-violet-600" />} n={d.saliendo.length}>
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {d.saliendo.map((c) => (
              <Renglon key={c.id} c={c} detalle={dondeEsta(c)} />
            ))}
          </ul>
        </Seccion>
      )}

      {d.actividad.length > 0 && (
        <Seccion titulo="Actividad reciente" icono={<Clock className="size-4 text-slate-500" />}>
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {d.actividad.map((e) => (
              <li key={e.id}>
                <Link to={`/carros/${e.car_id}`} className="flex gap-3 px-4 py-2.5 text-sm hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-800">
                      <b className="font-semibold">{e.user_name ?? 'Alguien'}</b> · <span className="font-medium">{e.car_label}</span>
                    </p>
                    <p className="line-clamp-2 text-slate-600">{e.message}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">{hace(e.created_at)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {(puede('carros.agregar') || (puede('carros.vender') && yo?.agencias.includes(a.id))) && (
        <Link
          to={`/carros/nuevo?agencia=${a.id}${tipo ? `&tipo=${tipo}` : ''}`}
          className="fixed right-4 bottom-24 z-30 grid size-14 place-items-center rounded-2xl bg-marca-800 text-white shadow-lg shadow-marca-900/30 md:static md:inline-flex md:size-auto md:gap-2 md:px-4 md:py-2.5 md:text-sm md:font-semibold"
          aria-label={`Agregar carro en ${a.name}`}
        >
          <Plus className="size-6 md:size-4" /> <span className="hidden md:inline">Agregar carro en {a.name}</span>
        </Link>
      )}
    </div>
  );
}

export function Inicio() {
  const { agencia, tipo } = useApartado();
  const agencias = useAgencias();
  // Si la agencia guardada ya no existe, se muestra el apartado general.
  const valida = agencia === 'general' || agencias.length === 0 || agencias.some((a) => a.id === agencia);
  return (
    <div className="space-y-5">
      <Selector />
      {agencia === 'general' || !valida ? <Resumen tipo={tipo} incrustado /> : <ApartadoAgencia id={agencia} tipo={tipo} />}
    </div>
  );
}
