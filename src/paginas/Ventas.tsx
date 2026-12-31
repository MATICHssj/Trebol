import { BadgeDollarSign, Download, LoaderCircle, Pencil, Percent, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { bonosDe, comisionDe, PARTES_REPORTE, TIPOS_COMISION, type ReglaComision, type TipoComision } from '../../shared/comisiones';
import { alcanceTotal } from '../../shared/roles';
import type { Venta } from '../../shared/tipos';
import { api } from '../api';
import { diaCorto, diaMx, Opciones, PieFormulario, useEnviar } from '../apoyo';
import { HojasMes } from '../componentes/HojasMes';
import { Campo, Cargando, Encabezado, InsigniaCondicion, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useAgencias, useDirectorio } from '../datos';
import { useSesion } from '../sesion';
import { precio, useDatos } from '../util';

interface Reporte {
  desde: string;
  hasta: string;
  ve_costos: boolean;
  ventas: Venta[];
  puede_comision: boolean;
  reglas: ReglaComision[];
  ocultos: string[];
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
  const [params] = useSearchParams();
  const [agencia, setAgencia] = useState(params.get('agencia') ?? '');
  const [modal, setModal] = useState<'comisiones' | 'vista' | null>(null);
  const [linea, setLinea] = useState('');
  const [exportando, setExportando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const hoy = diaMx();
  const mes = hoy.slice(0, 7);
  const n = MESES[periodo];
  const meses = useMemo(() => Array.from({ length: n }, (_, i) => mesAntes(mes, n - 1 - i)), [mes, n]);
  // Para comparar se piden también los mismos meses anteriores
  const desdeAntes = `${mesAntes(mes, n * 2 - 1)}-01`;
  const { datos, error, cargando, recargar } = useDatos(() => api<Reporte>(`/ventas?desde=${desdeAntes}&hasta=${hoy}${agencia ? `&agencia=${agencia}` : ''}${linea ? `&linea=${linea}` : ''}`), [desdeAntes, agencia, linea]);

  const reglas = datos?.reglas ?? [];
  const costos = !!datos?.ve_costos;
  const ve = (k: string) => !datos?.ocultos.includes(k);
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
      await exportarVentas(ventas, { costos, reglas, ve, mesDe: deMes }, `${meses[0]}-01`, hoy);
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
          <div className="flex gap-2">
            <button className="btn-secundario px-3" onClick={() => setModal('vista')} disabled={!datos} aria-label="Personalizar reporte">
              <SlidersHorizontal className="size-4" /> <span className="hidden sm:inline">Personalizar</span>
            </button>
            <button className="btn-secundario px-3" onClick={exportar} disabled={exportando || !ventas.length} aria-label="Bajar en Excel">
              {exportando ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} <span className="hidden sm:inline">Bajar en Excel</span>
            </button>
          </div>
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
            {costos && ve('c_ganancia') && <Cifra nombre="Ganancia" valor={conCosto ? precioCorto(gan) : '—'} antes={suma(antes, ganancia)} ahora={gan} nota={conCosto < ventas.length ? `En ${conCosto} con costo anotado` : undefined} />}
            <Cifra nombre="Tardan en venderse" valor={`${promedioDias(ventas)} días`} antes={promedioDias(antes)} ahora={promedioDias(ventas)} menosEsMejor />
          </div>
          {n > 1 && ve('meses') && <PorMes meses={meses} ventas={ventas} deMes={deMes} costos={costos && ve('c_ganancia')} />}
          <div className="grid gap-4 lg:grid-cols-2">
            {ve('asesores') && <Ranking titulo="Por asesor" grupos={porAsesor} />}
            {porAgencia.length > 1 && ve('agencias') && <Ranking titulo="Por agencia" grupos={porAgencia} />}
          </div>
          {ve('comisiones') && <Comisiones meses={meses} ventas={ventas} reglas={reglas} deMes={deMes} puede={!!datos?.puede_comision} cambiar={() => setModal('comisiones')} />}
          {ve('autos') && <Tabla ventas={ventas} costos={costos} ve={ve} reglas={reglas} />}
        </>
      )}
      <section className="tarjeta p-4">
        <h2 className="font-semibold text-slate-900">Hojas de cada mes</h2>
        <p className="mt-1 mb-1 text-sm text-slate-600">Se hacen solas el día 1 y ya no cambian, aunque después corrijas una comisión.</p>
        <HojasMes limite={3} />
      </section>
      {modal === 'vista' && datos && <ModalVista ocultos={datos.ocultos} costos={costos} cerrar={() => setModal(null)} hecho={() => (setModal(null), recargar(true))} />}
      {modal === 'comisiones' && (
        <ModalComisiones reglas={reglas} agencias={yo && alcanceTotal(yo) ? agencias : mias} linea={yo?.area ?? null} costos={costos} cerrar={() => setModal(null)} hecho={() => recargar(true)} />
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

/** «Es de seminuevos y vendió 2 nuevos» */
function fueraDeLinea(l: Venta[]) {
  const n = l.filter((v) => v.seller_area && v.seller_area !== v.condition).length;
  if (!n) return null;
  const nuevos = l[0].seller_area === 'seminuevo';
  return <span className="block text-[13px] text-slate-600">Es de {nuevos ? 'seminuevos' : 'nuevos'} y vendió {n} {nuevos ? (n === 1 ? 'nuevo' : 'nuevos') : n === 1 ? 'seminuevo' : 'seminuevos'}</span>;
}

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
            {titulo === 'Por asesor' && fueraDeLinea(g.ventas)}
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

function Tabla({ ventas, costos: ganan, ve, reglas }: { ventas: Venta[]; costos: boolean; ve: (k: string) => boolean; reglas: ReglaComision[] }) {
  const costos = ganan && ve('c_ganancia');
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
              {ve('c_agencia') && <th className="px-2 py-2 font-medium">Agencia</th>}
              <th className="px-2 py-2 font-medium">Asesor</th>
              {ve('c_cliente') && <th className="px-2 py-2 font-medium">Cliente</th>}
              <th className="px-2 py-2 text-right font-medium">Vendido en</th>
              {costos && <th className="px-2 py-2 text-right font-medium">Ganancia</th>}
              {ve('c_comision') && <th className="px-2 py-2 text-right font-medium">Comisión</th>}
              {ve('c_dias') && <th className="px-4 py-2 text-right font-medium">Días</th>}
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
                  {ve('c_agencia') && <td className="px-2 py-2 text-slate-600">{v.agency_name}</td>}
                  <td className="px-2 py-2 text-slate-600">
                    {v.seller_name ?? '—'}
                    {v.seller_area && v.seller_area !== v.condition && <span className="block text-xs text-slate-500">es de {v.seller_area === 'nuevo' ? 'nuevos' : 'seminuevos'}</span>}
                  </td>
                  {ve('c_cliente') && <td className="px-2 py-2 text-slate-600">{v.client ?? '—'}</td>}
                  <td className="px-2 py-2 text-right text-slate-900 tabular-nums">{precio(v.sold_price) ?? '—'}</td>
                  {costos && <td className={`px-2 py-2 text-right tabular-nums ${g !== null && g < 0 ? 'text-red-700' : 'text-slate-900'}`}>{g === null ? '—' : precio(g)}</td>}
                  {ve('c_comision') && <td className="px-2 py-2 text-right text-slate-900 tabular-nums">{precio(comisionDe(reglas, v)) ?? '—'}</td>}
                  {ve('c_dias') && <td className="px-4 py-2 text-right text-slate-900 tabular-nums">{v.dias}</td>}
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

// ---------------------------------------------------------------------------
// Comisiones

const textoRegla = (r: ReglaComision) =>
  `${r.kind === 'fijo' ? `${precio(r.value)} por auto` : `${r.value} ${TIPOS_COMISION.find((x) => x.valor === r.kind)!.nombre}`}${r.bonus_amount ? `, y ${precio(r.bonus_amount)} de bono al vender ${r.bonus_cars} en el mes` : ''}`;

/** Lo que le toca a cada asesor en un mes, con las reglas que puso el gerente. */
function Comisiones({ meses, ventas, reglas, deMes, puede, cambiar }: { meses: string[]; ventas: Venta[]; reglas: ReglaComision[]; deMes: (v: Venta) => string; puede: boolean; cambiar: () => void }) {
  const [elegido, setElegido] = useState('');
  const mes = meses.includes(elegido) ? elegido : meses[meses.length - 1];
  const del = ventas.filter((v) => deMes(v) === mes && v.seller_id);
  const bonos = bonosDe(reglas, del, deMes);
  const suyas = new Map<string, Venta[]>();
  for (const v of del) suyas.set(v.seller_id!, [...(suyas.get(v.seller_id!) ?? []), v]);
  const filas = [...suyas]
    .map(([id, l]) => ({ id, nombre: l[0].seller_name, n: l.length, comision: suma(l, (v) => comisionDe(reglas, v)), bono: bonos.get(id) ?? 0, faltan: l.filter((v) => comisionDe(reglas, v) === null).length }))
    .sort((a, b) => b.comision + b.bono - a.comision - a.bono);
  const faltan = filas.reduce((s, f) => s + f.faltan, 0);
  return (
    <section className="tarjeta overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 pt-4 pb-2">
        <h2 className="mr-auto font-semibold text-slate-900">Comisiones</h2>
        {meses.length > 1 && (
          <select className="entrada h-10 w-auto py-0 text-sm" aria-label="Mes de las comisiones" value={mes} onChange={(e) => setElegido(e.target.value)}>
            {[...meses].reverse().map((m) => (
              <option key={m} value={m}>
                {nombreMes(m, MES_LARGO)}
              </option>
            ))}
          </select>
        )}
        {puede && (
          <button className="btn-secundario h-10 px-3 py-0 text-sm" onClick={cambiar}>
            <Percent className="size-4" /> Cambiar comisiones
          </button>
        )}
      </div>
      {filas.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500 [&>th]:px-2 [&>th]:py-2 [&>th]:font-medium [&>th:first-child]:pl-4 [&>th:last-child]:pr-4 [&>th:not(:first-child)]:text-right">
                <th>Asesor</th><th>Autos</th><th>Comisión</th><th>Bono</th><th>Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {filas.map((f) => (
                <tr key={f.id} className="text-slate-700 [&>td]:px-2 [&>td]:py-2 [&>td:first-child]:pl-4 [&>td:last-child]:pr-4 [&>td:not(:first-child)]:text-right">
                  <td className="font-medium text-slate-900">{f.nombre}</td><td>{f.n}</td><td>{precio(f.comision)}</td><td>{f.bono ? precio(f.bono) : '—'}</td><td className="font-bold text-slate-900">{precio(f.comision + f.bono)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-300 font-bold text-slate-900 tabular-nums">
              <tr className="[&>td]:px-2 [&>td]:py-2 [&>td:first-child]:pl-4 [&>td:last-child]:pr-4 [&>td:not(:first-child)]:text-right">
                <td>Total</td><td>{del.length}</td><td>{precio(filas.reduce((s, f) => s + f.comision, 0))}</td><td>{precio(filas.reduce((s, f) => s + f.bono, 0))}</td><td>{precio(filas.reduce((s, f) => s + f.comision + f.bono, 0))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p className="px-4 pb-2 text-sm text-slate-600">Nadie ha vendido en {nombreMes(mes, MES_LARGO)}.</p>
      )}
      <p className="px-4 py-3 text-[13px] text-slate-600">
        {faltan > 0 && <b className="text-amber-800">{faltan === 1 ? 'Hay 1 auto sin comisión calculada' : `Hay ${faltan} autos sin comisión calculada`}: falta la regla de su agencia, el precio de venta o el costo. </b>}
        Es un cálculo para revisar antes de pagar; no incluye impuestos.
      </p>
    </section>
  );
}

const VACIA = { agencia: '', condition: 'nuevo', seller_id: '', kind: 'precio' as TipoComision, value: '', bonus_cars: '', bonus_amount: '' };

function ModalComisiones({ reglas, agencias, linea, costos, cerrar, hecho }: { reglas: ReglaComision[]; agencias: { id: string; name: string }[]; linea: string | null; costos: boolean; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, enviar } = useEnviar();
  const personas = useDirectorio();
  const nueva = { ...VACIA, condition: linea ?? 'nuevo', agencia: agencias.length === 1 ? agencias[0].id : '' };
  const [f, setF] = useState<typeof VACIA | null>(null);
  const pon = (k: keyof typeof VACIA) => (e: { target: { value: string } }) => setF({ ...f!, [k]: e.target.value });
  const mandar = (body: object) => enviar(() => api('/ventas/comision', { method: 'PUT', body })).then((ok) => ok && (setF(null), hecho()));
  const suyas = reglas.filter((r) => agencias.some((a) => a.id === r.agency_id));
  return (
    <Modal titulo={f ? 'Comisión' : 'Comisiones'} abierto cerrar={f ? () => setF(null) : cerrar}>
      {f ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void mandar({ agencias: f.agencia ? [f.agencia] : agencias.map((a) => a.id), condition: f.condition, seller_id: f.seller_id || null, kind: f.kind, value: f.value, bonus_cars: f.bonus_cars || null, bonus_amount: f.bonus_amount || null });
          }}
        >
          {agencias.length > 1 && (
            <Campo etiqueta="Agencia">
              <select className="entrada" value={f.agencia} onChange={pon('agencia')}>
                <option value="">Todas las mías ({agencias.length})</option>
                {agencias.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Campo>
          )}
          {!linea && <Opciones valor={f.condition} columnas="grid-cols-2" opciones={[{ valor: 'nuevo', nombre: 'Nuevos' }, { valor: 'seminuevo', nombre: 'Seminuevos' }]} elegir={(v) => setF({ ...f, condition: v })} />}
          <Campo etiqueta="¿Para quién?" ayuda="Si alguien gana distinto, elígelo aquí. Su regla vale más que la general.">
            <select className="entrada" value={f.seller_id} onChange={pon('seller_id')}>
              <option value="">Todos los que vendan ahí</option>
              {personas.filter((p) => p.role !== 'caseta' && p.role !== 'taller' && p.role !== 'preparador').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Campo>
          <Opciones valor={f.kind} opciones={TIPOS_COMISION.filter((x) => costos || x.valor !== 'ganancia')} elegir={(v) => setF({ ...f, kind: v })} />
          <Campo etiqueta={f.kind === 'fijo' ? 'Pesos por auto' : 'Porcentaje'}>
            <input className="entrada" required inputMode="decimal" value={f.value} onChange={pon('value')} placeholder={f.kind === 'fijo' ? 'Ej. 3500' : 'Ej. 1.5'} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Bono al vender (opcional)" ayuda="Autos en el mes">
              <input className="entrada" inputMode="numeric" value={f.bonus_cars} onChange={pon('bonus_cars')} placeholder="Ej. 5" />
            </Campo>
            <Campo etiqueta="De cuánto es" ayuda="Pesos">
              <input className="entrada" inputMode="numeric" value={f.bonus_amount} onChange={pon('bonus_amount')} placeholder="Ej. 5000" />
            </Campo>
          </div>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setF(null)} boton="Guardar" />
        </form>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">Pon cuánto gana cada quien por auto vendido. Al cambiarla se vuelve a calcular todo el reporte, también los meses pasados.</p>
          {error && <MensajeError texto={error} />}
          {agencias.map((a) => {
            const l = suyas.filter((r) => r.agency_id === a.id);
            return (
              <section key={a.id}>
                <h3 className="mb-1 text-sm font-bold text-slate-900">{a.name}</h3>
                {l.length ? (
                  <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                    {l.map((r) => (
                      <li key={r.condition + r.seller_id} className="flex items-center gap-1 py-1.5 pr-1.5 pl-3">
                        <span className="min-w-0 flex-1 text-sm">
                          <b className="block text-slate-900">{r.condition === 'nuevo' ? 'Nuevos' : 'Seminuevos'}{r.seller_id && `, solo ${r.seller_name}`}</b>
                          <span className="text-slate-600">{textoRegla(r)}</span>
                        </span>
                        <button className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label={`Cambiar la de ${r.condition === 'nuevo' ? 'nuevos' : 'seminuevos'}${r.seller_id ? ` de ${r.seller_name}` : ''} en ${a.name}`} onClick={() => setF({ agencia: a.id, condition: r.condition, seller_id: r.seller_id, kind: r.kind, value: String(r.value), bonus_cars: String(r.bonus_cars ?? ''), bonus_amount: String(r.bonus_amount ?? '') })}>
                          <Pencil className="size-4" />
                        </button>
                        <button className="grid size-10 place-items-center rounded-lg text-slate-600 hover:bg-red-50 hover:text-red-700" disabled={enviando} aria-label={`Quitar la de ${r.condition === 'nuevo' ? 'nuevos' : 'seminuevos'}${r.seller_id ? ` de ${r.seller_name}` : ''} en ${a.name}`} onClick={() => mandar({ agencias: [a.id], condition: r.condition, seller_id: r.seller_id || null })}>
                          <Trash2 className="size-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-600">Sin comisiones.</p>
                )}
              </section>
            );
          })}
          <button className="btn-primario w-full" onClick={() => setF(nueva)}>
            <Plus className="size-4" /> Agregar comisión
          </button>
        </div>
      )}
    </Modal>
  );
}

/** Qué partes del reporte quiere ver. Se guarda para cada persona. */
function ModalVista({ ocultos, costos, cerrar, hecho }: { ocultos: string[]; costos: boolean; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, enviar } = useEnviar();
  const [fuera, setFuera] = useState(ocultos);
  return (
    <Modal titulo="Personalizar reporte" abierto cerrar={cerrar}>
      <form className="space-y-3" onSubmit={async (e) => (e.preventDefault(), (await enviar(() => api('/ventas/vista', { method: 'PUT', body: { ocultos: fuera } }))) && hecho())}>
        <p className="text-sm text-slate-600">Elige qué quieres ver. Solo cambia tu reporte y tu Excel, no los de los demás.</p>
        <ul className="grid gap-x-4 sm:grid-cols-2">
          {PARTES_REPORTE.filter((x) => costos || x.clave !== 'c_ganancia').map((x) => (
            <li key={x.clave}>
              <label className="flex cursor-pointer items-center gap-2.5 py-2 text-[15px] text-slate-900">
                <input type="checkbox" className="size-5 accent-marca-700" checked={!fuera.includes(x.clave)} onChange={(e) => setFuera(e.target.checked ? fuera.filter((k) => k !== x.clave) : [...fuera, x.clave])} />
                {x.nombre}
              </label>
            </li>
          ))}
        </ul>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}
