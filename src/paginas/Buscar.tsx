import { CarFront, ChevronRight, CircleAlert, MapPin, Plus, ScanLine, Search, SlidersHorizontal, Truck, Wrench, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { agregaAutos } from '../../shared/reglas';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { OpcionesUbicacion } from '../componentes/Ubicaciones';
import { Cargando, FotoCarro, InsigniaCondicion, InsigniaDias, InsigniaEstado, MensajeError, Ubicacion, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { diasDesde, numero, precio, rangoAntiguedad, useDatos, useDebounce } from '../util';

const FILTROS_ESTADO = [
  { valor: 'activos', nombre: 'En inventario' },
  { valor: 'disponible', nombre: 'Disponibles' },
  { valor: 'apartado', nombre: 'Apartados' },
  { valor: 'taller', nombre: 'En taller' },
  { valor: 'vendido', nombre: 'Vendidos' },
  { valor: 'por_entregar', nombre: 'Por entregar' },
  { valor: 'todos', nombre: 'Todos' },
];

const ORDEN = new Intl.Collator('es');

/** Precio, tachado si tiene precio de oferta. */
export function PrecioCarro({ carro, grande }: { carro: Pick<Carro, 'price' | 'sale_price'>; grande?: boolean }) {
  if (carro.price === null) return <span className="text-sm text-slate-400">Sin precio</span>;
  const oferta = carro.sale_price !== null && carro.sale_price < carro.price;
  return (
    <span className="flex shrink-0 flex-col items-end leading-tight">
      {oferta && <span className="text-xs text-slate-400 line-through">{precio(carro.price)}</span>}
      <span className={`font-bold tabular-nums ${oferta ? 'text-exito-700' : 'text-slate-900'} ${grande ? 'text-lg' : 'text-sm'}`}>
        {precio(oferta ? carro.sale_price : carro.price)}
      </span>
    </span>
  );
}

export function TarjetaCarro({ carro }: { carro: Carro }) {
  const detalles = [carro.version, carro.color, carro.mileage !== null ? `${numero(carro.mileage)} km` : null, carro.plates].filter(Boolean);
  return (
    <Link
      to={`/carros/${carro.id}`}
      className={`tarjeta flex gap-3 overflow-hidden p-2.5 transition hover:border-slate-300 hover:shadow-md ${
        carro.reportes_abiertos > 0 ? 'border-orange-200 bg-orange-50/40' : carro.transito ? 'border-violet-200 bg-violet-50/40' : ''
      }`}
    >
      <div className="relative shrink-0">
        <FotoCarro fotoId={carro.cover_photo_id} color={carro.color} className="h-[84px] w-[112px] rounded-xl sm:h-24 sm:w-32" />
        <span className="absolute top-1.5 left-1.5">
          <InsigniaCondicion condicion={carro.condition} />
        </span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 truncate font-semibold text-slate-900">
            {carro.brand} {carro.model} <span className="font-normal text-slate-500">{carro.year}</span>
          </h3>
          <span className="flex shrink-0 items-center gap-1">
            {carro.status !== 'vendido' && <InsigniaDias desde={carro.created_at} minimo={61} />}
            <InsigniaEstado estado={carro.status} />
          </span>
        </div>
        <p className="truncate text-[13px] text-slate-500">{detalles.join(' · ') || 'Sin detalles'}</p>
        {carro.home_agency_name && (carro.transito || carro.home_agency_id !== carro.agency_id) && (
          <p className="truncate text-xs text-slate-500">
            Es de <b className="font-semibold text-slate-700">{carro.home_agency_name}</b>
          </p>
        )}
        {carro.reportes_abiertos > 0 && (
          <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-orange-700">
            <CircleAlert className="size-3.5" /> Ubicación en duda
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <Ubicacion carro={carro} />
          <PrecioCarro carro={carro} />
        </div>
      </div>
    </Link>
  );
}

/** Renglón sencillo del inventario. */
export function Renglon({ c, conModelo, conDias }: { c: Carro; conModelo?: boolean; conDias?: boolean }) {
  const lugar = c.transito ? (
    <span className="inline-flex items-center gap-1 text-violet-700">
      <Truck className="size-3.5" /> Hacia {c.transito.to_agency_name}
    </span>
  ) : c.agency_kind === 'taller' ? (
    <span className="inline-flex items-center gap-1 text-orange-700">
      <Wrench className="size-3.5" /> {c.agency_name}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1">
      <MapPin className="size-3.5 text-marca-600" /> {c.agency_name ?? '—'}
    </span>
  );
  return (
    <li>
      <Link to={`/carros/${c.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
        <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-12 w-16 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[15px] text-slate-900">
            <span className="truncate font-semibold">
              {conModelo ? `${c.brand} ${c.model} ${[c.version, c.year].filter(Boolean).join(' ')}` : [c.version, c.year].filter(Boolean).join(' ') || c.model}
            </span>
            {!conModelo && <span className="truncate text-slate-500">· {c.color ?? 'sin color'}</span>}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-[13px] text-slate-600">
            <span className="truncate">{lugar}</span>
            {c.reportes_abiertos > 0 && <CircleAlert className="size-3.5 shrink-0 text-orange-600" aria-label="Ubicación en duda" />}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <PrecioCarro carro={c} />
          <span className="flex items-center gap-1">
            {c.status !== 'vendido' && <InsigniaDias desde={c.created_at} minimo={conDias ? 0 : 61} />}
            <InsigniaEstado estado={c.status} />
          </span>
        </div>
        <ChevronRight className="hidden size-4 shrink-0 text-slate-300 sm:block" />
      </Link>
    </li>
  );
}

export function Buscar() {
  const { puede, yo } = useSesion();
  const agrega = !!yo && agregaAutos(yo.permissions);
  const agencias = useAgencias();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const agencia = params.get('agencia') ?? '';
  const estado = params.get('estado') ?? 'activos';
  const tipo = params.get('tipo') ?? '';
  const de = params.get('de') ?? '';
  const ubicacionExtra = params.get('ubicacion') ?? '';
  const agrupar = params.get('agrupar') === 'agencia' ? 'agencia' : params.get('agrupar') === 'antiguedad' ? 'antiguedad' : 'modelo';
  const falta = params.get('falta') ?? '';
  const dias = params.get('dias') ?? '';
  const apartado = params.get('apartado') ?? '';
  const qDiferida = useDebounce(q, 250);
  const [verFiltros, setVerFiltros] = useState(estado !== 'activos' || agencia === 'transito' || agencia === 'revisar' || !!falta || !!dias || !!apartado || agrupar !== 'modelo');

  const poner = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  // Se piden todos los tipos para poder contar nuevos y seminuevos; el tipo se filtra aquí.
  const { datos, error, cargando, recargar } = useDatos(
    () => {
      const p = new URLSearchParams({ q: qDiferida, estado, limite: '1000' });
      if (de) p.set('de', de);
      if (falta) p.set('falta', falta);
      if (dias) p.set('dias', dias);
      if (apartado) p.set('apartado', apartado);
      if (ubicacionExtra) p.set('ubicacion', ubicacionExtra);
      if (agencia === 'transito' || agencia === 'revisar') p.set('ubicacion', agencia);
      else if (agencia) p.set('agencia', agencia);
      return api<Carro[]>(`/carros?${p}`);
    },
    [qDiferida, agencia, estado, de, ubicacionExtra, falta, dias, apartado],
    60_000,
  );

  const todos = useMemo(() => datos ?? [], [datos]);
  const lista = useMemo(() => (tipo ? todos.filter((c) => c.condition === tipo) : todos), [todos, tipo]);
  const conteo = { '': todos.length, nuevo: todos.filter((c) => c.condition === 'nuevo').length, seminuevo: todos.filter((c) => c.condition === 'seminuevo').length };
  const disponibles = lista.filter((c) => c.status === 'disponible').length;

  // Agrupado por modelo (alfabético) o por agencia (la propia primero; luego talleres y en camino)
  const grupos = useMemo(() => {
    const m = new Map<string, Carro[]>();
    const orden = [...lista].sort((a, b) => ORDEN.compare(`${a.brand} ${a.model}`, `${b.brand} ${b.model}`) || (b.year ?? 0) - (a.year ?? 0));
    const llave = (c: Carro) =>
      agrupar === 'antiguedad'
        ? rangoAntiguedad(diasDesde(c.created_at)).nombre
        : agrupar === 'modelo'
          ? `${c.brand} ${c.model}`
          : c.transito
            ? 'En camino'
            : c.agency_kind === 'taller'
              ? `Taller: ${c.agency_name}`
              : (c.agency_name ?? 'Sin agencia');
    // Por antigüedad: los que llevan más tiempo primero
    const base = agrupar === 'antiguedad' ? [...lista].sort((a, b) => a.created_at.localeCompare(b.created_at)) : orden;
    for (const c of base) {
      const k = llave(c);
      const g = m.get(k);
      if (g) g.push(c);
      else m.set(k, [c]);
    }
    const entradas = [...m.entries()];
    if (agrupar === 'agencia') {
      const peso = (k: string) => (k === yo?.agency_name ? 0 : k === 'En camino' ? 3 : k.startsWith('Taller: ') ? 2 : 1);
      entradas.sort(([a], [b]) => peso(a) - peso(b) || a.localeCompare(b, 'es'));
    }
    return entradas;
  }, [lista, agrupar, yo?.agency_name]);

  // Se dibujan de 60 en 60 conforme se baja: con cientos de autos la pantalla sigue ligera
  const [ver, setVer] = useState(60);
  const fin = useRef<HTMLButtonElement>(null);
  useEffect(() => setVer(60), [params]);
  useEffect(() => {
    if (!fin.current) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && setVer((n) => n + 60), { rootMargin: '600px' });
    o.observe(fin.current);
    return () => o.disconnect();
  }, [ver, lista.length]);
  let quedan = ver;
  const visibles = grupos.flatMap(([k, l]) => {
    const g = l.slice(0, Math.max(0, quedan));
    quedan -= l.length;
    return g.length ? [[k, l, g] as const] : [];
  });

  const hayFiltros = q || agencia || tipo || de || ubicacionExtra || falta || dias || apartado || estado !== 'activos';
  const nombreDe = agencias.find((a) => a.id === de)?.name;
  const filtrosActivos = (estado !== 'activos' ? 1 : 0) + (agencia === 'transito' || agencia === 'revisar' ? 1 : 0) + (falta ? 1 : 0) + (dias ? 1 : 0) + (apartado ? 1 : 0);

  return (
    <div>
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Inventario</h1>
          <p className="text-sm text-slate-500">
            {cargando && !datos ? 'Cargando…' : `${lista.length} ${lista.length === 1 ? 'carro' : 'carros'} · ${disponibles} disponibles`}
          </p>
        </div>
        {agrega && (
          <Link to="/carros/nuevo" className="btn-primario hidden md:inline-flex">
            <Plus className="size-4" /> Agregar carro
          </Link>
        )}
      </div>

      <div className="sticky top-14 z-20 -mx-4 space-y-2.5 bg-fondo/95 px-4 pt-1 pb-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            inputMode="search"
            className="entrada h-12 pr-20 pl-11 text-base shadow-sm"
            placeholder="Busca: onix rojo, ABC-123, 2021…"
            value={q}
            onChange={(e) => poner('q', e.target.value)}
            aria-label="Buscar carros"
          />
          <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
            {q && (
              <button className="grid size-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100" onClick={() => poner('q', '')} aria-label="Borrar búsqueda">
                <X className="size-4" />
              </button>
            )}
            <Link to="/escanear" className="grid size-9 place-items-center rounded-lg bg-marca-50 text-marca-700 hover:bg-marca-100" aria-label="Escanear código QR" title="Escanear código QR">
              <ScanLine className="size-5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-3 rounded-2xl bg-slate-200/70 p-1" role="tablist" aria-label="Nuevos o seminuevos">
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
              onClick={() => poner('tipo', v)}
              className={`h-10 rounded-xl text-[15px] font-semibold transition ${tipo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {n} <span className="text-xs font-bold text-slate-400 tabular-nums">{datos ? conteo[v] : ''}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <select
            className="entrada h-10 min-w-0 flex-1 py-0 pr-8 text-sm"
            value={agencia === 'transito' || agencia === 'revisar' ? '' : agencia}
            onChange={(e) => poner('agencia', e.target.value)}
            aria-label="Agencia"
          >
            <option value="">Todas las agencias</option>
            <OpcionesUbicacion lista={agencias} />
          </select>
          {yo?.agency_id && agencia !== yo.agency_id && (
            <button className="btn-secundario h-10 shrink-0 px-3 py-0" onClick={() => poner('agencia', yo.agency_id!)}>
              Mi agencia
            </button>
          )}
          <button
            className={`btn h-10 shrink-0 px-3 py-0 ring-1 ring-inset ${verFiltros || filtrosActivos ? 'bg-marca-50 text-marca-800 ring-marca-200' : 'bg-white text-slate-700 ring-slate-300'}`}
            onClick={() => setVerFiltros(!verFiltros)}
            aria-expanded={verFiltros}
            aria-label="Filtros"
          >
            <SlidersHorizontal className="size-4" /> <span className="hidden sm:inline">Filtros</span>
            {filtrosActivos > 0 && <span className="rounded-full bg-marca-700 px-1.5 text-[11px] text-white">{filtrosActivos}</span>}
          </button>
        </div>

        {verFiltros && (
          <div className="tarjeta space-y-2.5 p-3">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-500">Agrupar por</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['modelo', 'Modelo'],
                  ['agencia', 'Agencia'],
                  ['antiguedad', 'Días en inventario'],
                ].map(([v, n]) => (
                  <button
                    key={v}
                    onClick={() => poner('agrupar', v === 'modelo' ? '' : v)}
                    className={`h-9 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
                      agrupar === v ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-500">Estado</div>
              <div className="flex flex-wrap gap-1.5">
                {FILTROS_ESTADO.map((f) => (
                  <button
                    key={f.valor}
                    onClick={() => poner('estado', f.valor === 'activos' ? '' : f.valor)}
                    className={`h-9 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
                      estado === f.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.nombre}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-500">Solo mostrar</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['transito', 'En camino'],
                  ['revisar', 'Ubicación en duda'],
                ].map(([v, n]) => (
                  <button
                    key={v}
                    onClick={() => poner('agencia', agencia === v ? '' : v)}
                    className={`h-9 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
                      agencia === v ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                {(
                  [
                    ['falta', 'foto', 'Sin foto'],
                    ['falta', 'precio', 'Sin precio'],
                    ['falta', 'placas', 'Sin placas'],
                    ['dias', '90', 'Más de 90 días'],
                    ['apartado', 'vencido', 'Apartados vencidos'],
                  ] as const
                ).map(([k, v, n]) => {
                  const activo = (k === 'falta' ? falta : k === 'dias' ? dias : apartado) === v;
                  return (
                    <button
                      key={n}
                      onClick={() => poner(k, activo ? '' : v)}
                      className={`h-9 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
                        activo ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {de && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-marca-100 py-1 pr-1 pl-3 text-sm font-medium text-marca-900">
            Carros de {nombreDe ?? 'la agencia'}
            {ubicacionExtra === 'fuera' ? ' que están fuera' : ''}
            <button
              className="grid size-6 place-items-center rounded-full hover:bg-marca-200"
              onClick={() => {
                const p = new URLSearchParams(params);
                p.delete('de');
                p.delete('ubicacion');
                setParams(p, { replace: true });
              }}
              aria-label="Quitar filtro de agencia"
            >
              <X className="size-3.5" />
            </button>
          </span>
        )}
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : lista.length === 0 ? (
        <Vacio
          icono={<CarFront className="size-7" />}
          titulo={hayFiltros ? 'No se encontraron carros' : 'Todavía no hay carros'}
          texto={hayFiltros ? 'Prueba con otras palabras o quita los filtros.' : 'Cuando alguien agregue carros aparecerán aquí.'}
        >
          {hayFiltros && (
            <button className="btn-secundario" onClick={() => setParams({}, { replace: true })}>
              Quitar filtros
            </button>
          )}
        </Vacio>
      ) : (
        <div className="space-y-4">
          {visibles.map(([modelo, carros, aqui]) => (
            <section key={modelo}>
              <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-bold text-slate-800">
                {modelo}
                <span className="rounded-full bg-slate-200 px-2 text-xs font-bold text-slate-600 tabular-nums">{carros.length}</span>
                {agrupar === 'modelo' && (
                  <span className="flex gap-1">
                    {[...new Set(carros.map((c) => c.condition))].map((k) => (
                      <InsigniaCondicion key={k} condicion={k} />
                    ))}
                  </span>
                )}
              </h2>
              <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
                {aqui.map((c) => (
                  <Renglon key={c.id} c={c} conModelo={agrupar !== 'modelo'} conDias={agrupar === 'antiguedad'} />
                ))}
              </ul>
            </section>
          ))}
          {lista.length > ver && (
            <button ref={fin} className="btn-secundario w-full" onClick={() => setVer(ver + 60)}>
              Ver más ({lista.length - ver})
            </button>
          )}
          {todos.length === 1000 && <p className="text-center text-xs text-slate-500">Se muestran los primeros 1,000. Usa el buscador para afinar.</p>}
        </div>
      )}

      {agrega && (
        <Link
          to="/carros/nuevo"
          className="fixed right-4 bottom-24 z-30 grid size-14 place-items-center rounded-2xl bg-marca-800 text-white shadow-lg shadow-marca-900/30 md:hidden"
          aria-label="Agregar carro"
        >
          <Plus className="size-6" />
        </Link>
      )}
    </div>
  );
}
