import { ArrowRight, Check, Clock, Route, Search, Truck, Undo2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { HORAS_DEMORA } from '../../shared/reglas';
import type { EstadoTraslado, Movimiento } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, EnlaceLugar, EnlacePersona, Encabezado, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias, useDirectorio } from '../datos';
import { fecha, hace, horasDesde, useDatos, useDebounce } from '../util';

const ESTADOS: { valor: '' | EstadoTraslado; nombre: string }[] = [
  { valor: '', nombre: 'Todos' },
  { valor: 'transito', nombre: 'En camino' },
  { valor: 'entregado', nombre: 'Entregados' },
  { valor: 'cancelado', nombre: 'Cancelados' },
];

const PERIODOS = [
  { valor: '7', nombre: 'Últimos 7 días' },
  { valor: '30', nombre: 'Últimos 30 días' },
  { valor: '90', nombre: 'Últimos 3 meses' },
  { valor: '0', nombre: 'Todo' },
];

function duracion(desde: string, hasta: string): string {
  const min = Math.round((new Date(hasta).getTime() - new Date(desde).getTime()) / 60_000);
  if (min < 1) return 'menos de 1 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${min % 60 ? `${min % 60} min` : ''}`.trim();
  return `${Math.round(h / 24)} días`;
}

const ESTILO: Record<EstadoTraslado, { clase: string; icono: ReactNode; nombre: string }> = {
  transito: { clase: 'bg-violet-100 text-violet-800', icono: <Truck className="size-3.5" />, nombre: 'En camino' },
  entregado: { clase: 'bg-trebol-100 text-trebol-800', icono: <Check className="size-3.5" />, nombre: 'Entregado' },
  cancelado: { clase: 'bg-slate-200 text-slate-700', icono: <Undo2 className="size-3.5" />, nombre: 'Cancelado' },
};

function Fila({ m }: { m: Movimiento }) {
  const e = ESTILO[m.status];
  const demorado = m.status === 'transito' && horasDesde(m.started_at) > HORAS_DEMORA;
  return (
    <li className={`tarjeta p-3.5 ${demorado ? 'border-amber-300 bg-amber-50/50' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <Link to={`/carros/${m.car_id}`} className="min-w-0 hover:underline">
          <div className="truncate font-semibold text-slate-900">{m.car_label}</div>
          <div className="truncate text-xs text-slate-500">{[m.car_color, m.car_plates, m.car_stock].filter(Boolean).join(' · ')}</div>
        </Link>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${e.clase}`}>
          {e.icono} {demorado ? 'Demorado' : e.nombre}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[15px] font-semibold text-slate-800">
        <EnlaceLugar id={m.from_agency_id} kind={m.from_agency_kind} nombre={m.from_agency_name} />
        <ArrowRight className="size-4 text-slate-400" />
        <EnlaceLugar id={m.to_agency_id} kind={m.to_agency_kind} nombre={m.to_agency_name} />
        {!!m.transfer && <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-800 uppercase">Traspaso</span>}
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="inline text-slate-500">Lo llevó: </dt>
          <dd className="inline font-medium text-slate-800">
            <EnlacePersona id={m.driver_id} nombre={m.driver_name ?? '—'} />
          </dd>
        </div>
        <div>
          <dt className="inline text-slate-500">Registró la salida: </dt>
          <dd className="inline text-slate-800">
            <EnlacePersona id={m.started_by_id} nombre={m.started_by_name ?? '—'} /> · {fecha(m.started_at)}
          </dd>
        </div>
        {m.status !== 'transito' && (
          <div className="sm:col-span-2">
            <dt className="inline text-slate-500">{m.status === 'entregado' ? 'Recibió: ' : 'Canceló: '}</dt>
            <dd className="inline text-slate-800">
              <EnlacePersona id={m.closed_by_id} nombre={m.closed_by_name ?? '—'} />
              {m.closed_at && ` · ${fecha(m.closed_at)}`}
              {m.status === 'entregado' && m.closed_at && <span className="text-slate-500"> · tardó {duracion(m.started_at, m.closed_at)}</span>}
            </dd>
          </div>
        )}
        {m.status === 'transito' && (
          <div className={`flex items-center gap-1 sm:col-span-2 ${demorado ? 'font-semibold text-amber-800' : 'text-violet-800'}`}>
            <Clock className="size-3.5" /> Salió {hace(m.started_at)} y nadie ha confirmado que llegó
          </div>
        )}
      </dl>
      {(m.notes || m.close_notes) && (
        <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[13px] text-slate-600">{[m.notes, m.close_notes].filter(Boolean).join(' / ')}</p>
      )}
    </li>
  );
}

export function Movimientos() {
  const agencias = useAgencias();
  const personas = useDirectorio();
  const [params, setParams] = useSearchParams();
  const estado = params.get('estado') ?? '';
  const agencia = params.get('agencia') ?? '';
  const persona = params.get('persona') ?? '';
  const dias = params.get('dias') ?? '30';
  const q = params.get('q') ?? '';
  const qDiferida = useDebounce(q, 250);

  const poner = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const { datos, error, cargando, recargar } = useDatos(
    () => api<Movimiento[]>(`/movimientos?${new URLSearchParams({ estado, agencia, persona, dias, q: qDiferida })}`),
    [estado, agencia, persona, dias, qDiferida],
    30_000,
  );

  const enCamino = datos?.filter((m) => m.status === 'transito').length ?? 0;

  return (
    <div>
      <Encabezado titulo="Movimientos" subtitulo="Bitácora de traslados: de dónde salió cada carro, a dónde fue, quién lo llevó y quién lo recibió." />

      <div className="tarjeta mb-4 space-y-2.5 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className="entrada h-11 pl-9"
            placeholder="Carro, placas o número de inventario"
            value={q}
            onChange={(e) => poner('q', e.target.value)}
            aria-label="Buscar en la bitácora"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
          <select className="entrada h-10 py-0 text-sm" value={agencia} onChange={(e) => poner('agencia', e.target.value)} aria-label="Agencia">
            <option value="">Todas las agencias</option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <select className="entrada h-10 py-0 text-sm" value={persona} onChange={(e) => poner('persona', e.target.value)} aria-label="Persona">
            <option value="">Todas las personas</option>
            {personas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="entrada col-span-2 h-10 py-0 text-sm md:col-span-1" value={dias} onChange={(e) => poner('dias', e.target.value === '30' ? '' : e.target.value)} aria-label="Periodo">
            {PERIODOS.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {ESTADOS.map((e) => (
            <button
              key={e.valor}
              onClick={() => poner('estado', e.valor)}
              className={`h-9 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-inset ${
                estado === e.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {e.nombre}
            </button>
          ))}
          {(agencia || persona || q || estado) && (
            <button className="ml-auto inline-flex h-9 shrink-0 items-center gap-1 px-2 text-sm font-medium text-slate-500" onClick={() => setParams({}, { replace: true })}>
              <X className="size-4" /> Quitar filtros
            </button>
          )}
        </div>
      </div>

      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : datos && datos.length === 0 ? (
        <Vacio icono={<Route className="size-7" />} titulo="Sin movimientos" texto="No hay traslados con esos filtros." />
      ) : (
        datos && (
          <>
            <p className="mb-2 text-xs font-medium text-slate-500">
              {datos.length} {datos.length === 1 ? 'traslado' : 'traslados'}
              {enCamino ? ` · ${enCamino} en camino` : ''}
            </p>
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {datos.map((m) => (
                <Fila key={m.id} m={m} />
              ))}
            </ul>
          </>
        )
      )}
    </div>
  );
}
