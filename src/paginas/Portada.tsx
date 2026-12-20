import {
  ShieldCheck,
  History,
  ListChecks,
  ArrowRight,
  BadgePercent,
  ClipboardList,
  Users,
  CarFront,
  House,
  LayoutDashboard,
  Map as IconoMapa,
  MapPin,
  Plus,
  Route,
  ScanLine,
  Search,
  Store,
  Tag,
  Truck,
  Wrench,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Carro, Condicion } from '../../shared/tipos';
import { api } from '../api';
import { FachadaFondo, Emblema } from '../componentes/Marca';
import { Cargando, FotoCarro, InsigniaCondicion, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useApartado } from '../espacio';
import { useSesion } from '../sesion';
import { enlaceLugar, esMia, tituloCarro, useDatos } from '../util';
import { PrecioCarro, Renglon } from './Buscar';
import { Pendientes } from '../componentes/Pendientes';
import { GRUPO } from '../grupo';

function saludo() {
  const h = new Date().getHours();
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

function Acceso({ a, icono, color, children }: { a: string; icono: ReactNode; color: string; children: ReactNode }) {
  return (
    <Link to={a} className="group flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition hover:bg-white">
      <span className={`grid size-12 place-items-center rounded-2xl shadow-sm transition group-hover:scale-105 ${color}`}>{icono}</span>
      <span className="text-[12px] leading-tight font-semibold text-slate-700">{children}</span>
    </Link>
  );
}

function Titulo({ children, mas }: { children: ReactNode; mas?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{children}</h2>
      {mas}
    </div>
  );
}

const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
const conOferta = (c: Carro) => c.status === 'disponible' && (!c.promo_until || c.promo_until >= hoy()) && ((c.sale_price !== null && c.price !== null && c.sale_price < c.price) || !!c.promo_text);

export function Portada() {
  const { yo, puede } = useSesion();
  const navegar = useNavigate();
  const { tipo, cambiar } = useApartado();
  const agencias = useAgencias();
  const [texto, setTexto] = useState('');
  // Grupos con agencias de varias marcas: se filtran por marca (Toyota, Honda…)
  const [marca, setMarca] = useState('');
  const { datos, error, cargando, recargar } = useDatos(() => api<Carro[]>('/carros?estado=activos&limite=1000'), [], 30_000);

  function buscar(e: FormEvent) {
    e.preventDefault();
    navegar(texto.trim() ? `/buscar?q=${encodeURIComponent(texto.trim())}` : '/buscar');
  }

  const todos = datos ?? [];
  const lista = tipo ? todos.filter((c) => c.condition === tipo) : todos;
  const disponibles = lista.filter((c) => c.status === 'disponible').length;
  const enCamino = lista.filter((c) => c.transito);
  const enTaller = lista.filter((c) => !c.transito && c.agency_kind === 'taller');
  const ofertas = lista.filter(conOferta);
  const lugares = agencias
    .filter((a) => a.kind === 'agencia' || a.kind === 'bodega')
    .sort((a, b) => Number(a.kind === 'bodega') - Number(b.kind === 'bodega'));
  const deMias = (id: string) => esMia(yo, id, lugares.length);
  lugares.sort((a, b) => Number(deMias(b.id)) - Number(deMias(a.id)));
  const marcas = [...new Set(lugares.map((a) => a.brand).filter((m): m is string => !!m))].sort((a, b) => Number(/^seminuevo/i.test(a)) - Number(/^seminuevo/i.test(b)) || a.localeCompare(b));
  const visibles = marca && marcas.includes(marca) ? lugares.filter((a) => a.brand === marca) : lugares;
  const deLugar = (id: string) => lista.filter((c) => !c.transito && c.agency_id === id);
  const primerNombre = yo?.name.split(' ')[0] ?? '';

  return (
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      {/* Portada: saludo con la fachada de una agencia de fondo */}
      <section className="relative overflow-hidden bg-gradient-to-br from-marca-950 via-marca-900 to-marca-700 px-4 pt-7 pb-20 text-white md:rounded-b-[2.5rem] md:px-8 md:pt-12 md:pb-24">
        <FachadaFondo className="pointer-events-none absolute inset-x-0 bottom-0 h-[78%] w-full" />
        <div className="relative mx-auto max-w-5xl">
          <p className="flex items-center gap-2 text-xs font-bold tracking-wide text-oro-300 uppercase">
            <span className="h-px w-6 bg-oro-300" /> {GRUPO.nombre} · Nuevos y seminuevos
          </p>
          <h1 className="mt-2 text-3xl leading-[1.05] font-extrabold tracking-tight [text-wrap:balance] md:text-5xl">
            {saludo()}, {primerNombre}
          </h1>
          <p className="mt-2 max-w-md text-white/85">
            {datos
              ? `Hoy hay ${lista.length} ${tipo === 'nuevo' ? 'nuevos' : tipo === 'seminuevo' ? 'seminuevos' : 'autos'} en inventario, ${disponibles} disponibles${enCamino.length ? ` y ${enCamino.length} en camino` : ''}.`
              : 'Cargando el inventario…'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {yo?.agency_name && (
              <Link to="/agencia/mia" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-semibold ring-1 ring-white/20 backdrop-blur-sm hover:bg-white/15">
                <House className="size-4 text-oro-300" /> Tu agencia: {yo.agency_name}
              </Link>
            )}
            {ofertas.length > 0 && (
              <a href="#ofertas" className="inline-flex items-center gap-1.5 rounded-full bg-trebol-500/90 px-3 py-1.5 font-semibold hover:bg-trebol-500">
                <Tag className="size-4" /> {ofertas.length} con oferta
              </a>
            )}
          </div>
        </div>
      </section>

      <div className="relative mx-auto max-w-5xl space-y-8 px-4 md:px-8">
        {/* Buscador */}
        <form onSubmit={buscar} className="-mt-9 flex gap-2 rounded-2xl bg-white p-2 shadow-xl ring-1 shadow-marca-900/10 ring-slate-200">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              className="h-12 w-full rounded-xl pr-3 pl-10 text-base outline-none placeholder:text-slate-400 focus:bg-slate-50"
              placeholder="¿Qué carro buscas? Modelo, color, placas…"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              aria-label="Buscar en el inventario"
            />
          </div>
          <Link to="/escanear" className="grid size-12 shrink-0 place-items-center rounded-xl bg-marca-50 text-marca-700 hover:bg-marca-100" aria-label="Escanear código QR">
            <ScanLine className="size-5" />
          </Link>
          <button className="btn-primario hidden h-12 px-5 sm:inline-flex">Buscar</button>
        </form>

        {/* Lo que le toca a la persona hoy */}
        <Pendientes />

        {/* Accesos rápidos */}
        <section className="grid grid-cols-4 gap-1 sm:grid-cols-8">
          <Acceso a="/buscar" color="bg-marca-700 text-white" icono={<CarFront className="size-6" />}>
            Inventario
          </Acceso>
          <Acceso a="/agencia/mia" color="bg-marca-100 text-marca-800" icono={<House className="size-6" />}>
            Mi agencia
          </Acceso>
          {puede('carros.agregar') ? (
            <Acceso a="/carros/nuevo" color="bg-trebol-500 text-white" icono={<Plus className="size-6" />}>
              Agregar carro
            </Acceso>
          ) : (
            <Acceso a="/resumen" color="bg-trebol-500 text-white" icono={<LayoutDashboard className="size-6" />}>
              Resumen
            </Acceso>
          )}
          <Acceso a="/escanear" color="bg-slate-800 text-white" icono={<ScanLine className="size-6" />}>
            Escanear QR
          </Acceso>
          <Acceso a="/ubicaciones" color="bg-sky-100 text-sky-800" icono={<IconoMapa className="size-6" />}>
            Mapa
          </Acceso>
          <Acceso a="/movimientos" color="bg-violet-100 text-violet-800" icono={<Route className="size-6" />}>
            Movimientos
          </Acceso>
          {puede('carros.mover') && (
            <Acceso a="/conteo/mia" color="bg-sky-600 text-white" icono={<ListChecks className="size-6" />}>
              Conteo de patio
            </Acceso>
          )}
          <Acceso a="/actividad" color="bg-slate-800 text-oro-300" icono={<History className="size-6" />}>
            Registro
          </Acceso>
          <Acceso a="/catalogo" color="bg-oro-100 text-oro-700" icono={<Store className="size-6" />}>
            Catálogo clientes
          </Acceso>
          {puede('catalogo.gestionar') ? (
            <Acceso a="/promociones" color="bg-trebol-100 text-trebol-800" icono={<BadgePercent className="size-6" />}>
              Promociones
            </Acceso>
          ) : (
            <Acceso a="/resumen" color="bg-trebol-100 text-trebol-800" icono={<LayoutDashboard className="size-6" />}>
              Resumen
            </Acceso>
          )}
          {(puede('usuarios.gestionar') || puede('usuarios.agencia')) && (
            <>
              <Acceso a="/panel" color="bg-marca-900 text-oro-300" icono={<ShieldCheck className="size-6" />}>
                Panel
              </Acceso>
              <Acceso a="/personal" color="bg-oro-400 text-marca-950" icono={<Users className="size-6" />}>
                Personal{yo?.usuarios_pendientes ? ` (${yo.usuarios_pendientes})` : ''}
              </Acceso>
              <Acceso a="/altas-bajas" color="bg-red-100 text-red-700" icono={<ClipboardList className="size-6" />}>
                Altas y bajas
              </Acceso>
              <Acceso a="/resumen" color="bg-slate-200 text-slate-700" icono={<LayoutDashboard className="size-6" />}>
                Resumen
              </Acceso>
            </>
          )}
        </section>

        {/* Nuevos / seminuevos */}
        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1" role="tablist" aria-label="Nuevos o seminuevos">
          {(
            [
              ['', 'Todos', todos.length],
              ['nuevo', 'Nuevos', todos.filter((c) => c.condition === 'nuevo').length],
              ['seminuevo', 'Seminuevos', todos.filter((c) => c.condition === 'seminuevo').length],
            ] as [('' | Condicion), string, number][]
          ).map(([v, n, k]) => (
            <button
              key={v}
              role="tab"
              aria-selected={tipo === v}
              onClick={() => cambiar({ tipo: v })}
              className={`h-11 rounded-xl text-[15px] font-semibold transition ${tipo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {n} <span className="text-xs font-bold text-slate-400 tabular-nums">{datos ? k : ''}</span>
            </button>
          ))}
        </div>

        {error && <MensajeError texto={error} reintentar={() => recargar()} />}
        {cargando && !datos ? (
          <Cargando />
        ) : (
          <>
            {/* Agencias */}
            <section>
              <Titulo
                mas={
                  <Link to="/ubicaciones" className="text-sm font-semibold text-marca-700 hover:underline">
                    Ver en el mapa
                  </Link>
                }
              >
                Nuestras agencias
              </Titulo>
              {marcas.length > 1 && (
                <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filtrar agencias por marca">
                  {['', ...marcas].map((m) => (
                    <button
                      key={m || 'todas'}
                      type="button"
                      onClick={() => setMarca(m)}
                      aria-pressed={marca === m}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ring-inset transition ${
                        marca === m ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {m || 'Todas'}
                      <span className={`ml-1.5 text-xs tabular-nums ${marca === m ? 'text-white/70' : 'text-slate-400'}`}>
                        {m ? lugares.filter((a) => a.brand === m).length : lugares.length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
                {visibles.map((a) => {
                  const cs = deLugar(a.id);
                  const mia = deMias(a.id);
                  const llegan = lista.filter((c) => c.transito?.to_agency_id === a.id).length;
                  return (
                    <div
                      key={a.id}
                      className={`group relative w-64 shrink-0 snap-start overflow-hidden rounded-3xl p-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg md:w-auto ${
                        a.kind === 'bodega' ? 'bg-gradient-to-br from-slate-700 to-slate-900' : 'bg-gradient-to-br from-marca-700 to-marca-900'
                      } ${mia ? 'ring-2 ring-oro-400' : ''}`}
                    >
                      <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-6 -bottom-8 size-32 opacity-10" aria-hidden>
                        <Emblema color="#fff" />
                      </svg>
                      <div className="relative">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold tracking-wide text-white/70 uppercase">{a.kind === 'bodega' ? 'Bodega' : !a.brand ? 'Agencia' : /^seminuevo/i.test(a.brand) ? 'Seminuevos' : `Agencia ${a.brand}`}</span>
                          {mia && <span className="rounded-full bg-oro-400 px-2 py-0.5 text-[10px] font-extrabold text-marca-950 uppercase">Tu agencia</span>}
                        </div>
                        <h3 className="mt-0.5 text-xl leading-tight font-extrabold">{a.name}</h3>
                      </div>
                      {/* Toda la tarjeta abre el panel de la agencia con todos sus carros */}
                      <Link to={enlaceLugar(a)} className="absolute inset-0 rounded-3xl" aria-label={`Ver todos los carros de ${a.name}`} />
                      {/* Las cifras llevan directo a sus nuevos o seminuevos */}
                      <div className="relative z-10 mt-3 flex gap-1.5">
                        <Link to={enlaceLugar(a, 'nuevo')} className="rounded-xl px-2 py-1 hover:bg-white/10" aria-label={`Nuevos de ${a.name}`}>
                          <div className="text-2xl font-extrabold tabular-nums">{cs.filter((c) => c.condition === 'nuevo').length}</div>
                          <div className="text-[11px] text-white/70">Nuevos</div>
                        </Link>
                        <Link to={enlaceLugar(a, 'seminuevo')} className="rounded-xl px-2 py-1 hover:bg-white/10" aria-label={`Seminuevos de ${a.name}`}>
                          <div className="text-2xl font-extrabold tabular-nums">{cs.filter((c) => c.condition === 'seminuevo').length}</div>
                          <div className="text-[11px] text-white/70">Seminuevos</div>
                        </Link>
                        {llegan > 0 && (
                          <div className="pointer-events-none px-2 py-1">
                            <div className="text-2xl font-extrabold text-violet-200 tabular-nums">+{llegan}</div>
                            <div className="text-[11px] text-white/70">Llegando</div>
                          </div>
                        )}
                      </div>
                      <div className="pointer-events-none relative mt-2 flex items-center gap-1 text-[13px] font-semibold text-oro-300">
                        Ver sus carros <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Ofertas */}
            {ofertas.length > 0 && (
              <section id="ofertas" className="scroll-mt-20">
                <Titulo
                  mas={
                    <Link to="/catalogo" className="text-sm font-semibold text-marca-700 hover:underline">
                      Catálogo para clientes
                    </Link>
                  }
                >
                  Ofertas del momento
                </Titulo>
                <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0">
                  {ofertas.map((c) => (
                    <Link key={c.id} to={`/carros/${c.id}`} className="w-60 shrink-0 snap-start overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 transition hover:shadow-md">
                      <div className="relative">
                        <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="aspect-[16/10] w-full" />
                        <span className="absolute top-2 left-2">
                          <InsigniaCondicion condicion={c.condition} />
                        </span>
                        <span className="absolute right-2 bottom-2 inline-flex max-w-[90%] items-center gap-1 truncate rounded-full bg-trebol-500 px-2 py-0.5 text-[11px] font-bold text-white">
                          <Tag className="size-3" /> {c.promo_text ?? 'Oferta'}
                        </span>
                      </div>
                      <div className="flex items-end justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900">{tituloCarro(c)}</div>
                          <div className="flex items-center gap-1 truncate text-xs text-slate-500">
                            <MapPin className="size-3" /> {c.agency_name}
                          </div>
                        </div>
                        <PrecioCarro carro={c} />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {lista.length === 0 && <Vacio icono={<CarFront className="size-7" />} titulo="Todavía no hay carros" texto="Cuando alguien agregue carros aparecerán aquí, organizados por agencia." />}

            {/* Inventario por agencia */}
            {visibles.map((a) => {
              const cs = deLugar(a.id);
              if (!cs.length) return null;
              const muestra = cs.slice(0, 4);
              return (
                <section key={a.id} id={`ag-${a.id}`} className="scroll-mt-20">
                  <Titulo
                    mas={
                      <Link to={enlaceLugar(a, tipo)} className="text-sm font-semibold text-marca-700 hover:underline">
                        Abrir {a.name}
                      </Link>
                    }
                  >
                    <Link to={enlaceLugar(a, tipo)} className="flex items-center gap-2 hover:underline">
                      {a.name}
                      <span className="rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-600 tabular-nums">{cs.length}</span>
                    </Link>
                  </Titulo>
                  <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                    {muestra.map((c) => (
                      <Renglon key={c.id} c={c} conModelo />
                    ))}
                  </ul>
                  {cs.length > muestra.length && (
                    <Link to={enlaceLugar(a, tipo)} className="mt-2 flex items-center justify-center gap-1.5 rounded-xl py-2 text-sm font-semibold text-marca-700 hover:bg-white">
                      Ver los {cs.length} de {a.name} <ArrowRight className="size-4" />
                    </Link>
                  )}
                </section>
              );
            })}

            {enTaller.length > 0 && (
              <section>
                <Titulo>
                  <span className="flex items-center gap-2">
                    <Wrench className="size-5 text-orange-600" /> En talleres
                  </span>
                </Titulo>
                <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                  {enTaller.map((c) => (
                    <Renglon key={c.id} c={c} conModelo />
                  ))}
                </ul>
              </section>
            )}

            {enCamino.length > 0 && (
              <section>
                <Titulo
                  mas={
                    <Link to="/movimientos?estado=transito" className="text-sm font-semibold text-marca-700 hover:underline">
                      Ver movimientos
                    </Link>
                  }
                >
                  <span className="flex items-center gap-2">
                    <Truck className="size-5 text-violet-600" /> En camino
                  </span>
                </Titulo>
                <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                  {enCamino.map((c) => (
                    <Renglon key={c.id} c={c} conModelo />
                  ))}
                </ul>
              </section>
            )}

          </>
        )}
      </div>

    </div>
  );
}
