// La cara del inicio, igual para todos los puestos: saludo con la fachada de la agencia, lo que cada quien más usa y las agencias del
// grupo. En medio va el trabajo de cada puesto (paginas/Mesa.tsx).
import { ArrowLeftRight, House, ScanLine, Search } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { tipoMesa, type MesaGerencia, type TipoMesa } from '../../shared/mesa';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { useAgencias } from '../datos';
import { GRUPO } from '../grupo';
import { accesosDe, colorDe } from '../secciones';
import { useSesion } from '../sesion';
import { enlaceLugar, esMia, useDatos } from '../util';
import { accionesNuevas } from './BarraTrabajo';
import { Emblema, FachadaFondo } from './Marca';

/** El botón principal de cada puesto. Los gerentes supervisan: no llevan ninguno, y escanear les queda en «Más herramientas». */
const PRINCIPAL: Partial<Record<TipoMesa, { a: string; nombre: string; icono: typeof ScanLine }>> = {
  ventas: { a: '/escanear', nombre: 'Escanear número de serie', icono: ScanLine },
  avaluos: { a: '/escanear', nombre: 'Escanear número de serie', icono: ScanLine },
  patio: { a: '/escanear?placas', nombre: 'Dar salida o entrada', icono: ArrowLeftRight },
};

type AgenciaMesa = MesaGerencia['agencias'][number];

const FECHA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' });

function saludo() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

/** Lo vendido contra la meta del mes: se llena solo y se pone verde al cumplirla. */
function Anillo({ n, de }: { n: number; de: number }) {
  const lleno = Math.min(1, n / de);
  const vuelta = 2 * Math.PI * 44;
  return (
    <div className="relative size-24 shrink-0 md:size-36" role="img" aria-label={`${n} de ${de} autos de la meta del mes`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="44" fill="var(--color-marca-950)" fillOpacity=".6" stroke="#fff" strokeOpacity=".18" strokeWidth="9" />
        <circle cx="50" cy="50" r="44" fill="none" stroke={lleno === 1 ? 'var(--color-exito-500)' : 'var(--color-oro-400)'} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${lleno * vuelta} ${vuelta}`} />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <b className="text-3xl font-extrabold tabular-nums md:text-5xl">{n}</b>
        <span className="mt-0.5 text-xs font-semibold text-white/85 md:mt-1 md:text-sm">de {de}</span>
      </span>
    </div>
  );
}

export function Bienvenida({ frase, lugar, meta, children }: { frase: ReactNode; lugar: string; meta?: { n: number; de: number }; /** Los números del puesto */ children?: ReactNode }) {
  const { yo } = useSesion();
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  if (!yo) return null;
  const puesto = tipoMesa(yo);
  const vigila = puesto === 'vigilancia';
  const agrega = puesto === 'ventas' || puesto === 'avaluos';
  const principal = PRINCIPAL[puesto];
  const chip = 'inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold ring-1 ring-white/25 hover:bg-white/20';
  function buscar(e: FormEvent) {
    e.preventDefault();
    navegar(texto.trim() ? `/buscar?q=${encodeURIComponent(texto.trim())}` : '/buscar');
  }
  return (
    <div className="-mx-4 -mt-4 md:mx-0 md:mt-0">
      <header className={`relative overflow-hidden bg-gradient-to-br from-marca-950 via-marca-900 to-marca-700 px-4 pt-6 text-white md:rounded-3xl md:px-8 md:pt-9 ${vigila ? 'pb-14 md:pb-16' : 'pb-16 md:pb-20'}`}>
        <FachadaFondo className="pointer-events-none absolute inset-x-0 bottom-0 h-[82%] w-full" />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
          <p className="text-sm font-semibold text-oro-300">
            {saludo()} · {FECHA.format(new Date())}
          </p>
          <h1 className="mt-1 text-4xl leading-[1.05] font-extrabold tracking-tight md:text-6xl">
            Hola, {yo.name.split(' ')[0]}
          </h1>
          <p className="mt-2 max-w-lg text-white/90 md:text-lg">{frase}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {principal && (
              <Link to={principal.a} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-oro-400 px-4 py-2 text-sm font-bold text-marca-950 hover:bg-oro-300 md:text-base">
                <principal.icono className="size-5" /> {principal.nombre}
              </Link>
            )}
            {agrega && (
              <Link to="/escanear?placas" className={chip}>
                <Search className="size-4 text-oro-300" /> Por placas
              </Link>
            )}
            <Link to={yo.agency_id ? '/agencia/mia' : '/ubicaciones'} className={`${chip} min-w-0 max-w-full ${agrega ? 'max-md:hidden' : ''}`}>
              <House className="size-4 shrink-0 text-oro-300" /> <span className="truncate">{lugar}</span>
            </Link>
            {/* En la computadora esto está en el botón «Nuevo» de arriba */}
            {agrega && accionesNuevas(yo).slice(0, 1).map((x) => (
              <Link key={x.a} to={x.a} className={`${chip} md:hidden`}>
                <span className="text-oro-300">{x.icono}</span> {x.nombre} nuevo
              </Link>
            ))}
          </div>
          </div>
          {meta && <Anillo {...meta} />}
          </div>
          {children && <div className="mt-6 grid grid-cols-2 gap-2.5 max-md:[&>:last-child:nth-child(odd)]:col-span-2 md:auto-cols-fr md:grid-flow-col md:grid-cols-none md:gap-3">{children}</div>}
        </div>
      </header>
      {/* Vigilancia trae aquí su escáner (Caseta), y sus iconos van al final */}
      {!vigila && (
        <div className="relative -mt-10 px-4 md:-mt-12 md:px-8">
          <div className="rounded-3xl bg-white p-2 shadow-xl ring-1 shadow-marca-900/10 ring-slate-200 md:p-3">
            <form onSubmit={buscar} className="flex gap-2 md:hidden">
              <label className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-500" />
                <input type="search" className="h-12 w-full rounded-2xl bg-slate-100 pr-3 pl-10 text-base outline-none placeholder:text-slate-500 focus:ring-2 focus:ring-marca-600" placeholder="Modelo, color o placas" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Buscar en el inventario" />
              </label>
            </form>
            <MasUsadas />
          </div>
        </div>
      )}
    </div>
  );
}

/** Lo que cada puesto abre a diario, a un toque. */
export function MasUsadas() {
  const { yo } = useSesion();
  return (
    <nav aria-label="Lo que más usas" className="grid grid-cols-4 gap-1 pt-2 md:flex md:justify-around md:pt-0">
      {accesosDe(yo).map((x) => (
        <Link key={x.a} to={x.a} className="group flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition hover:bg-slate-50 md:w-28">
          <span className={`grid size-12 place-items-center rounded-2xl shadow-sm transition group-hover:-translate-y-0.5 md:size-14 ${colorDe(x.a)}`}>
            <x.icono className="size-6 md:size-7" />
          </span>
          <span className="text-[12px] leading-tight font-semibold text-slate-700 md:text-[13px]">{x.corto ?? x.nombre}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Las agencias del grupo, con la tuya primero. A los gerentes les dice también cuánto vendió cada una de las suyas. */
export function ElGrupo({ mias }: { mias?: AgenciaMesa[] }) {
  const { yo } = useSesion();
  const agencias = useAgencias();
  const [todas, setTodas] = useState(false);
  const { datos } = useDatos(() => (mias ? Promise.resolve([]) : api<Carro[]>('/carros?estado=activos&limite=1000')), [!mias], 60_000);
  if (!yo || !datos) return null;
  const propia = (id: string) => esMia(yo, id, agencias.length);
  const lugares = mias
    ? mias.map((a) => ({ ...a, kind: 'agencia', brand: agencias.find((x) => x.id === a.id)?.brand ?? null, cifras: [['Autos', a.inventario], ...(a.ventas !== null ? [['Vendidos este mes', a.ventas]] : [])] as [string, number][] }))
    : agencias
        .filter((a) => a.kind === 'agencia')
        .sort((a, b) => Number(propia(b.id)) - Number(propia(a.id)))
        .map((a) => {
          const aqui = datos.filter((c) => !c.transito && c.agency_id === a.id);
          return { ...a, cifras: [['Nuevos', aqui.filter((c) => c.condition === 'nuevo').length], ['Seminuevos', aqui.filter((c) => c.condition === 'seminuevo').length]] as [string, number][] };
        });
  if (!lugares.length) return null;
  const conVentas = !!mias && mias.some((a) => a.ventas !== null);
  const peso = (c: [string, number][]) => (conVentas ? (c[1]?.[1] ?? 0) : c.reduce((s, [, k]) => s + k, 0));
  const mayor = Math.max(1, ...lugares.map((a) => peso(a.cifras)));
  const vista = todas ? lugares : lugares.slice(0, 4);
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{mias ? 'Por agencia' : `Las agencias de ${GRUPO.nombre}`}</h2>
        {lugares.length > 4 && (
          <button className="shrink-0 text-sm font-semibold text-marca-700 hover:underline" onClick={() => setTodas(!todas)} aria-expanded={todas}>
            {todas ? 'Ver menos' : `Ver las ${lugares.length}`}
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 md:gap-3 xl:grid-cols-4">
        {vista.map((a) => (
          <Link key={a.id} to={enlaceLugar(a)} className="relative flex flex-col overflow-hidden rounded-3xl bg-gradient-to-br from-marca-700 to-marca-900 p-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg">
            <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -right-6 -bottom-8 size-28 opacity-10" aria-hidden>
              <Emblema color="#fff" />
            </svg>
            <span className="text-xs font-semibold text-oro-300">{!mias && propia(a.id) ? 'Tu agencia' : (a.brand ?? 'Agencia')}</span>
            <b className="mt-0.5 mb-3 block text-lg leading-tight font-extrabold md:text-xl">{a.name}</b>
            <span className="relative mt-auto flex flex-wrap gap-x-4 gap-y-1">
              {a.cifras.map(([n, k]) => (
                <span key={n}>
                  <span className="block text-2xl font-extrabold tabular-nums">{k}</span>
                  <span className="block text-xs text-white/80">{n}</span>
                </span>
              ))}
            </span>
            {/* La barra compara: lo vendido con la que más vendió, o cuántos autos tiene con la que más tiene */}
            <span className="relative mt-3 block h-1.5 overflow-hidden rounded-full bg-white/20" aria-hidden>
              <span className="block h-full rounded-full bg-oro-400" style={{ width: `${(peso(a.cifras) / mayor) * 100}%` }} />
            </span>
          </Link>
        ))}
      </div>
      <p className="mt-2 text-[13px] text-slate-600">{conVentas ? 'La barra compara lo vendido con la agencia que más vendió.' : 'La barra compara sus autos con la agencia que más tiene.'}</p>
    </section>
  );
}
