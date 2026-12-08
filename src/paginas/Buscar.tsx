import { CarFront, Plus, Search, X } from 'lucide-react';
import { useSearchParams, Link } from 'react-router';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, FotoCarro, InsigniaEstado, MensajeError, Ubicacion, Vacio } from '../componentes/ui';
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
        carro.transito ? 'border-sky-200 bg-sky-50/40' : ''
      }`}
    >
      <FotoCarro fotoId={carro.cover_photo_id} color={carro.color} className="h-[84px] w-[112px] shrink-0 rounded-xl sm:h-24 sm:w-32" />
      <div className="flex min-w-0 flex-1 flex-col py-0.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-semibold text-slate-900">
            {carro.brand} {carro.model} <span className="font-normal text-slate-500">{carro.year}</span>
          </h3>
          <InsigniaEstado estado={carro.status} />
        </div>
        <p className="truncate text-[13px] text-slate-500">{detalles.join(' · ') || 'Sin detalles'}</p>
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
      if (agencia === 'transito') p.set('ubicacion', 'transito');
      else if (agencia) p.set('agencia', agencia);
      return api<Carro[]>(`/carros?${p}`);
    },
    [qDiferida, agencia, estado],
    30_000,
  );

  const hayFiltros = q || agencia || estado !== 'activos';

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
            className="entrada h-12 pr-10 pl-11 text-base shadow-sm"
            placeholder="Ej. versa rojo, ABC-123, 2021…"
            value={q}
            onChange={(e) => poner('q', e.target.value)}
            aria-label="Buscar carros"
          />
          {q && (
            <button
              className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-slate-400 hover:bg-slate-100"
              onClick={() => poner('q', '')}
              aria-label="Borrar búsqueda"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <div className="mt-2.5 flex gap-2">
          <select
            className="entrada h-9 w-auto max-w-[50%] shrink-0 py-0 pr-8 text-sm"
            value={agencia}
            onChange={(e) => poner('agencia', e.target.value)}
            aria-label="Filtrar por ubicación"
          >
            <option value="">Todas las agencias</option>
            <option value="transito">🚚 En camino</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <div className="-mr-4 flex gap-1.5 overflow-x-auto pr-4 [scrollbar-width:none] md:mr-0">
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
