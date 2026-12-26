import { BadgeDollarSign, Download, LoaderCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { alcanceTotal } from '../../shared/roles';
import type { Venta } from '../../shared/tipos';
import { api } from '../api';
import { diaCorto, diaMx, Opciones } from '../apoyo';
import { Cargando, Encabezado, InsigniaCondicion, MensajeError, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { precio, useDatos } from '../util';

interface Reporte {
  desde: string;
  hasta: string;
  ve_costos: boolean;
  ventas: Venta[];
}
type Periodo = 'mes' | 'tres' | 'seis' | 'ano';
const PERIODOS: { valor: Periodo; nombre: string }[] = [
  { valor: 'mes', nombre: 'Este mes' },
  { valor: 'tres', nombre: '3 meses' },
  { valor: 'seis', nombre: '6 meses' },
  { valor: 'ano', nombre: '12 meses' },
];
const MESES: Record<Periodo, number> = { mes: 1, tres: 3, seis: 6, ano: 12 };
const MES = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'short' });
const MES_LARGO = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const nombreMes = (m: string, f = MES) => f.format(new Date(`${m}-15T12:00:00Z`)).replace('.', '');
/** El mes «AAAA-MM» que está n meses antes. */
function mesAntes(m: string, n: number): string {
  const [a, b] = m.split('-').map(Number);
  return new Date(Date.UTC(a, b - 1 - n, 15)).toISOString().slice(0, 7);
}
/** $4.2 M, $380 mil: para cifras grandes en poco espacio. */
export function precioCorto(n: number): string {
  const s = n < 0 ? '−' : '';
  const x = Math.abs(n);
  return x >= 999_500 ? `${s}$${(x / 1_000_000).toFixed(x >= 9_950_000 ? 0 : 1)} M` : x >= 10_000 ? `${s}$${Math.round(x / 1000)} mil` : `${s}${precio(x)}`;
}
const suma = (l: Venta[], f: (v: Venta) => number | null) => l.reduce((s, v) => s + (f(v) ?? 0), 0);
const ganancia = (v: Venta) => (v.sold_price !== null && v.cost !== null ? v.sold_price - v.cost - (v.gastos ?? 0) : null);
const promedioDias = (l: Venta[]) => (l.length ? Math.round(suma(l, (v) => v.dias) / l.length) : 0);

/** Ventas por mes, agencia y asesor, y cuánto tarda en venderse cada auto. */
export function Ventas() {
  const { yo } = useSesion();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const mias = agencias.filter((a) => yo?.agencias.includes(a.id));
  // Igual que en el servidor: a quién le toca ver todas
  const todas = !!yo && (alcanceTotal(yo) || yo.permissions.includes('carros.confirmar_todas'));
  const [periodo, setPeriodo] = useState<Periodo>('seis');
  const [agencia, setAgencia] = useState('');
  const [linea, setLinea] = useState('');
  const [exportando, setExportando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const hoy = diaMx();
  const mes = hoy.slice(0, 7);
  const n = MESES[periodo];
  const meses = useMemo(() => Array.from({ length: n }, (_, i) => mesAntes(mes, n - 1 - i)), [mes, n]);
  // Para comparar se piden también los mismos meses anteriores
  const desdeAntes = `${mesAntes(mes, n * 2 - 1)}-01`;
  const { datos, error, cargando } = useDatos(() => api<Reporte>(`/ventas?desde=${desdeAntes}&hasta=${hoy}${agencia ? `&agencia=${agencia}` : ''}${linea ? `&linea=${linea}` : ''}`), [desdeAntes, agencia, linea]);

  const todasVentas = datos?.ventas ?? [];
  const deMes = (v: Venta) => diaMx(v.sold_at).slice(0, 7);
  const ventas = todasVentas.filter((v) => deMes(v) >= meses[0]);
  // Lo mismo, hasta el mismo día del mes, para no comparar un mes a medias con uno completo
  const corteAntes = `${mesAntes(mes, n)}-${hoy.slice(8)}`;
  const antes = todasVentas.filter((v) => deMes(v) < meses[0] && diaMx(v.sold_at) <= corteAntes);
  const total = suma(ventas, (v) => v.sold_price);
  const gan = suma(ventas, ganancia);
  const conCosto = ventas.filter((v) => ganancia(v) !== null).length;

  const agrupar = (clave: (v: Venta) => string | null, nombre: (v: Venta) => string | null) => {
    const m = new Map<string, { nombre: string; ventas: Venta[] }>();
    for (const v of ventas) {
      const k = clave(v) ?? '';
      const g = m.get(k) ?? { nombre: nombre(v) ?? 'Sin anotar', ventas: [] };
      g.ventas.push(v);
      m.set(k, g);
    }
    return [...m.values()].sort((a, b) => b.ventas.length - a.ventas.length || suma(b.ventas, (v) => v.sold_price) - suma(a.ventas, (v) => v.sold_price));
  };
  const porAgencia = agrupar((v) => v.agency_id, (v) => v.agency_name);
  const porAsesor = agrupar((v) => v.seller_id, (v) => v.seller_name);

  async function exportar() {
    setExportando(true);
    setAviso(null);
    try {
      const { exportarVentas } = await import('../exportar');
      await exportarVentas(ventas, !!datos?.ve_costos, `${meses[0]}-01`, hoy);
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="space-y-4">
      <Encabezado
        titulo="Reporte de ventas"
        subtitulo={`Del ${diaCorto(`${meses[0]}-01`)} a hoy.`}
        acciones={
          <button className="btn-secundario" onClick={exportar} disabled={exportando || !ventas.length}>
            {exportando ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Bajar en Excel
          </button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-auto sm:min-w-96">
          <Opciones valor={periodo} columnas="grid-cols-4" opciones={PERIODOS} elegir={setPeriodo} />
        </div>
        {(todas || mias.length > 1) && (
          <select className="entrada w-auto flex-1 sm:flex-none" value={agencia} onChange={(e) => setAgencia(e.target.value)} aria-label="Agencia">
            <option value="">{todas ? 'Todas las agencias' : 'Mis agencias'}</option>
            {(todas ? agencias : mias).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        {!yo?.area && (
          <select className="entrada w-auto flex-1 sm:flex-none" value={linea} onChange={(e) => setLinea(e.target.value)} aria-label="Nuevos o seminuevos">
            <option value="">Nuevos y seminuevos</option>
            <option value="nuevo">Solo nuevos</option>
            <option value="seminuevo">Solo seminuevos</option>
          </select>
        )}
      </div>
      {(error || aviso) && <MensajeError texto={(error ?? aviso)!} />}
      {cargando && !datos ? (
        <Cargando />
      ) : !ventas.length ? (
        <Vacio icono={<BadgeDollarSign className="size-7" />} titulo="No hay ventas en este periodo" texto="Las ventas se cuentan cuando un auto se marca «Vendido» en su ficha." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Cifra nombre="Autos vendidos" valor={String(ventas.length)} antes={antes.length} ahora={ventas.length} />
            <Cifra nombre="Vendido" valor={precioCorto(total)} antes={suma(antes, (v) => v.sold_price)} ahora={total} />
            {datos?.ve_costos && <Cifra nombre="Ganancia" valor={conCosto ? precioCorto(gan) : '—'} antes={suma(antes, ganancia)} ahora={gan} nota={conCosto < ventas.length ? `En ${conCosto} con costo anotado` : undefined} />}
            <Cifra nombre="Tardan en venderse" valor={`${promedioDias(ventas)} días`} antes={promedioDias(antes)} ahora={promedioDias(ventas)} menosEsMejor />
          </div>
          {n > 1 && <PorMes meses={meses} ventas={ventas} deMes={deMes} costos={!!datos?.ve_costos} />}
          <div className="grid gap-4 lg:grid-cols-2">
            {porAgencia.length > 1 && <Ranking titulo="Por agencia" grupos={porAgencia} />}
            <Ranking titulo="Por asesor" grupos={porAsesor} />
          </div>
          <Tabla ventas={ventas} costos={!!datos?.ve_costos} />
        </>
      )}
    </div>
  );
}

function Cifra({ nombre, valor, ahora, antes, menosEsMejor, nota }: { nombre: string; valor: string; ahora: number; antes: number; menosEsMejor?: boolean; nota?: string }) {
  const cambio = antes > 0 ? Math.round(((ahora - antes) / antes) * 100) : null;
  const bien = cambio !== null && (menosEsMejor ? cambio < 0 : cambio > 0);
  return (
    <div className="tarjeta p-4">
      <div className="text-sm text-slate-600">{nombre}</div>
      <div className="mt-0.5 text-2xl font-semibold text-slate-900">{valor}</div>
      {cambio !== null && (
        <div className="mt-0.5 text-xs text-slate-500">
          <b className={cambio === 0 ? 'text-slate-600' : bien ? 'text-exito-700' : 'text-red-700'}>
            {cambio > 0 ? '▲' : cambio < 0 ? '▼' : ''} {Math.abs(cambio)}%
          </b>{' '}
          contra el periodo anterior
        </div>
      )}
      {nota && <div className="mt-0.5 text-xs text-slate-500">{nota}</div>}
    </div>
  );
}

/** Columnas por mes: una sola serie, por eso no lleva leyenda. */
function PorMes({ meses, ventas, deMes, costos }: { meses: string[]; ventas: Venta[]; deMes: (v: Venta) => string; costos: boolean }) {
  const [sobre, setSobre] = useState<number | null>(null);
  const datos = meses.map((m) => ({ m, v: ventas.filter((v) => deMes(v) === m) }));
  const mayor = Math.max(1, ...datos.map((d) => d.v.length));
  const paso = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((p) => mayor / p <= 4) ?? 1000;
  const tope = Math.ceil(mayor / paso) * paso;
  const marcas = Array.from({ length: tope / paso + 1 }, (_, i) => i * paso);
  const ALTO = 180;
  const d = sobre !== null ? datos[sobre] : null;
  const actual = meses.length - 1;
  return (
    <section className="tarjeta p-4">
      <h2 className="font-semibold text-slate-900">Autos vendidos por mes</h2>
      <p className="mb-3 text-xs text-slate-500">{d ? '' : 'Pasa el dedo o el mouse por un mes para ver su detalle.'}&nbsp;</p>
      <div className="relative flex gap-2" onMouseLeave={() => setSobre(null)}>
        <div className="relative w-6 shrink-0 text-right text-[11px] text-slate-500 tabular-nums" style={{ height: ALTO }} aria-hidden>
          {marcas.map((x) => (
            <span key={x} className="absolute right-0 translate-y-1/2" style={{ bottom: (x / tope) * ALTO }}>
              {x}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="absolute inset-x-0 top-0" style={{ height: ALTO }} aria-hidden>
            {marcas.map((x) => (
              <span key={x} className="absolute inset-x-0 h-px bg-slate-200" style={{ bottom: (x / tope) * ALTO }} />
            ))}
          </div>
          <ul className="relative flex">
            {datos.map((x, i) => (
              <li key={x.m} className="min-w-0 flex-1">
                <button
                  type="button"
                  className="block w-full outline-offset-2"
                  onMouseEnter={() => setSobre(i)}
                  onFocus={() => setSobre(i)}
                  onClick={() => setSobre(i)}
                  aria-label={`${nombreMes(x.m, MES_LARGO)}: ${x.v.length} vendidos, ${precio(suma(x.v, (v) => v.sold_price))}`}
                >
                  <span className="flex items-end justify-center" style={{ height: ALTO }}>
                    <span
                      className={`block w-full max-w-6 rounded-t transition-colors ${sobre === null || sobre === i ? 'bg-marca-600' : 'bg-marca-300'}`}
                      style={{ height: x.v.length ? Math.max(3, (x.v.length / tope) * ALTO) : 0 }}
                    />
                  </span>
                  <span className={`mt-1 block truncate text-[11px] ${sobre === i ? 'font-bold text-slate-900' : 'text-slate-600'}`}>{nombreMes(x.m)}</span>
                </button>
              </li>
            ))}
          </ul>
          {d && sobre !== null && (
            <div
              className="pointer-events-none absolute -top-2 z-10 w-44 rounded-xl bg-white p-3 text-sm shadow-lg ring-1 ring-slate-200"
              style={{ left: `clamp(0px, calc(${((sobre + 0.5) / meses.length) * 100}% - 88px), calc(100% - 176px))` }}
              role="status"
            >
              <b className="block text-slate-900 capitalize">
                {nombreMes(d.m, MES_LARGO)}
                {sobre === actual && <span className="font-normal text-slate-500 normal-case"> (va)</span>}
              </b>
              <Dato n="Vendidos" v={String(d.v.length)} />
              <Dato n="Monto" v={precioCorto(suma(d.v, (v) => v.sold_price))} />
              {costos && <Dato n="Ganancia" v={precioCorto(suma(d.v, ganancia))} />}
              <Dato n="Tardaron" v={d.v.length ? `${promedioDias(d.v)} días` : '—'} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
const Dato = ({ n, v }: { n: string; v: string }) => (
  <span className="flex justify-between gap-3 text-slate-600">
    {n} <b className="text-slate-900 tabular-nums">{v}</b>
  </span>
);

function Ranking({ titulo, grupos }: { titulo: string; grupos: { nombre: string; ventas: Venta[] }[] }) {
  const [todos, setTodos] = useState(false);
  const mayor = Math.max(1, ...grupos.map((g) => g.ventas.length));
  const lista = todos ? grupos : grupos.slice(0, 7);
  return (
    <section className="tarjeta p-4">
      <h2 className="mb-3 font-semibold text-slate-900">{titulo}</h2>
      <ul className="space-y-3">
        {lista.map((g) => (
          <li key={g.nombre} title={`${g.nombre}: ${g.ventas.length} vendidos, ${precio(suma(g.ventas, (v) => v.sold_price))}, ${promedioDias(g.ventas)} días en promedio`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-slate-900">{g.nombre}</span>
              <span className="shrink-0 text-xs text-slate-500 tabular-nums">
                {precioCorto(suma(g.ventas, (v) => v.sold_price))} · {promedioDias(g.ventas)} días
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <span className="block h-3 rounded-r bg-marca-600" style={{ width: `calc((100% - 2.5rem) * ${g.ventas.length / mayor})`, minWidth: 3 }} />
              <b className="text-sm text-slate-900 tabular-nums">{g.ventas.length}</b>
            </div>
          </li>
        ))}
      </ul>
      {grupos.length > 7 && (
        <button className="mt-3 text-sm font-semibold text-marca-700" onClick={() => setTodos(!todos)}>
          {todos ? 'Ver menos' : `Ver los ${grupos.length}`}
        </button>
      )}
    </section>
  );
}

function Tabla({ ventas, costos }: { ventas: Venta[]; costos: boolean }) {
  const [n, setN] = useState(15);
  return (
    <section className="tarjeta overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 font-semibold text-slate-900">Auto por auto</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
              <th className="px-4 py-2 font-medium">Fecha</th>
              <th className="px-2 py-2 font-medium">Auto</th>
              <th className="px-2 py-2 font-medium">Agencia</th>
              <th className="px-2 py-2 font-medium">Asesor</th>
              <th className="px-2 py-2 text-right font-medium">Vendido en</th>
              {costos && <th className="px-2 py-2 text-right font-medium">Ganancia</th>}
              <th className="px-4 py-2 text-right font-medium">Días</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {ventas.slice(0, n).map((v) => {
              const g = ganancia(v);
              return (
                <tr key={v.id}>
                  <td className="px-4 py-2 text-slate-600">{diaCorto(diaMx(v.sold_at))}</td>
                  <td className="px-2 py-2">
                    <Link to={`/carros/${v.id}`} className="font-medium text-marca-800 hover:underline">
                      {v.label}
                    </Link>{' '}
                    <InsigniaCondicion condicion={v.condition} />
                  </td>
                  <td className="px-2 py-2 text-slate-600">{v.agency_name}</td>
                  <td className="px-2 py-2 text-slate-600">{v.seller_name ?? '—'}</td>
                  <td className="px-2 py-2 text-right text-slate-900 tabular-nums">{precio(v.sold_price) ?? '—'}</td>
                  {costos && <td className={`px-2 py-2 text-right tabular-nums ${g !== null && g < 0 ? 'text-red-700' : 'text-slate-900'}`}>{g === null ? '—' : precio(g)}</td>}
                  <td className="px-4 py-2 text-right text-slate-900 tabular-nums">{v.dias}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {ventas.length > n && (
        <button className="w-full py-3 text-sm font-semibold text-marca-700 hover:bg-slate-50" onClick={() => setN(n + 50)}>
          Ver más ({ventas.length - n})
        </button>
      )}
    </section>
  );
}
