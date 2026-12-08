import { CarFront, CircleAlert, Plus, ScanLine, Search, X } from 'lucide-react';
import { useSearchParams, Link } from 'react-router';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { OpcionesUbicacion } from '../componentes/Ubicaciones';
import { Cargando, FotoCarro, InsigniaCondicion, InsigniaEstado, MensajeError, Ubicacion, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { numero, precio, useDatos, useDebounce } from '../util';

const FILTROS_ESTADO = [
  { valor: 'activos', nombre: 'En inventario' },
  { valor: 'disponible', nombre: 'Disponibles' },
  { valor: 'apartado', nombre: 'Apartados' },
  { valor: 'taller', nombre: 'En taller' },
  { valor: 'vendido', nombre: 'Vendidos' },
  { valor: 'todos', nombre: 'Todos' },
];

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
          <h3 className="truncate font-semibold text-slate-900">
            {carro.brand} {carro.model} <span className="font-normal text-slate-500">{carro.year}</span>
          </h3>
          <InsigniaEstado estado={carro.status} />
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
          {carro.price !== null && <span className="shrink-0 text-sm font-bold text-slate-900">{precio(carro.price)}</span>}
        </div>
      </div>
    </Link>
  );
}

export function Buscar() {
  const { puede } = useSesion();
  const agencias = useAgencias();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const agencia = params.get('agencia') ?? '';
  const estado = params.get('estado') ?? 'activos';
  const tipo = params.get('tipo') ?? '';
  const de = params.get('de') ?? '';
  const ubicacionExtra = params.get('ubicacion') ?? '';
  const qDiferida = useDebounce(q, 250);

  const poner = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const { datos, error, cargando, recargar } = useDatos(
    () => {
      const p = new URLSearchParams({ q: qDiferida, estado });
      if (tipo) p.set('tipo', tipo);
      if (de) p.set('de', de);
      if (ubicacionExtra) p.set('ubicacion', ubicacionExtra);
      if (agencia === 'transito' || agencia === 'revisar') p.set('ubicacion', agencia);
      else if (agencia) p.set('agencia', agencia);
      return api<Carro[]>(`/carros?${p}`);
    },
    [qDiferida, agencia, estado, tipo, de, ubicacionExtra],
    30_000,
  );

  const hayFiltros = q || agencia || tipo || de || ubicacionExtra || estado !== 'activos';
  const nombreDe = agencias.find((a) => a.id === de)?.name;

  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">¿Qué carro buscas?</h1>
          <p className="text-sm text-slate-500">Marca, modelo, color, placas, VIN o número de inventario.</p>
        </div>
        {puede('carros.agregar') && (
          <Link to="/carros/nuevo" className="btn-primario hidden md:inline-flex">
            <Plus className="size-4" /> Agregar carro
          </Link>
        )}
      </div>

      <div className="sticky top-14 z-20 -mx-4 bg-fondo/95 px-4 pt-1 pb-3 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            inputMode="search"
            className="entrada h-12 pr-20 pl-11 text-base shadow-sm"
            placeholder="Ej. versa rojo, ABC-123, 2021…"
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
        <div className="mt-2.5 flex flex-wrap gap-2 md:flex-nowrap">
          <select
            className="entrada h-9 min-w-0 flex-1 py-0 pr-8 text-sm md:w-auto md:flex-none"
            value={agencia}
            onChange={(e) => poner('agencia', e.target.value)}
            aria-label="Filtrar por ubicación"
          >
            <option value="">Todos los lugares</option>
            <option value="transito">En camino</option>
            <option value="revisar">Ubicación en duda</option>
            <OpcionesUbicacion lista={agencias} />
          </select>
          <select
            className="entrada h-9 min-w-0 flex-1 py-0 pr-8 text-sm md:w-auto md:flex-none"
            value={tipo}
            onChange={(e) => poner('tipo', e.target.value)}
            aria-label="Nuevos o seminuevos"
          >
            <option value="">Nuevos y seminuevos</option>
            <option value="nuevo">Solo nuevos</option>
            <option value="seminuevo">Solo seminuevos</option>
          </select>
          <div className="-mr-4 flex basis-full gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none] md:mr-0 md:basis-auto">
            {FILTROS_ESTADO.map((f) => (
              <button
                key={f.valor}
                onClick={() => poner('estado', f.valor === 'activos' ? '' : f.valor)}
                className={`h-9 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-inset transition ${
                  estado === f.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                }`}
              >
                {f.nombre}
              </button>
            ))}
          </div>
        </div>
      </div>

      {de && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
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
        </div>
      )}
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : datos && datos.length === 0 ? (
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
        datos && (
          <>
            <p className="mb-2 text-xs font-medium text-slate-500">
              {datos.length === 300 ? 'Más de 300 resultados; afina la búsqueda' : `${datos.length} ${datos.length === 1 ? 'carro' : 'carros'}`}
            </p>
            <div className="grid gap-2.5 lg:grid-cols-2">
              {datos.map((c) => (
                <TarjetaCarro key={c.id} carro={c} />
              ))}
            </div>
          </>
        )
      )}

      {puede('carros.agregar') && (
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
