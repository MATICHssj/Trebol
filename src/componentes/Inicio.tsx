// La cara del inicio, igual para todos los puestos: saludo con la fachada de la agencia, lo que cada quien más usa y las agencias del
// grupo. En medio va el trabajo de cada puesto (paginas/Mesa.tsx).
import { House, ScanLine, Search } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { tipoMesa, type MesaGerencia } from '../../shared/mesa';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { useAgencias } from '../datos';
import { GRUPO } from '../grupo';
import { accesosDe, colorDe } from '../secciones';
import { useSesion } from '../sesion';
import { enlaceLugar, esMia, useDatos } from '../util';
import { accionesNuevas } from './BarraTrabajo';
import { Emblema, FachadaFondo } from './Marca';

type AgenciaMesa = MesaGerencia['agencias'][number];

function saludo() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
}

export function Bienvenida({ frase, lugar }: { frase: ReactNode; lugar: string }) {
  const { yo } = useSesion();
  const navegar = useNavigate();
  const [texto, setTexto] = useState('');
  if (!yo) return null;
  const vigila = tipoMesa(yo) === 'vigilancia';
  const chip = 'inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold ring-1 ring-white/25 hover:bg-white/20';
  function buscar(e: FormEvent) {
    e.preventDefault();
    navegar(texto.trim() ? `/buscar?q=${encodeURIComponent(texto.trim())}` : '/buscar');
  }
  return (
    <div className="-mx-4 -mt-4 md:mx-0 md:mt-0">
      <header className="relative overflow-hidden bg-gradient-to-br from-marca-950 via-marca-900 to-marca-700 px-4 pt-6 pb-16 text-white md:min-h-72 md:rounded-3xl md:px-8 md:pt-9 md:pb-20">
        <FachadaFondo className="pointer-events-none absolute inset-x-0 bottom-0 h-[82%] w-full" />
        <div className="relative">
          <h1 className="text-3xl leading-[1.05] font-extrabold tracking-tight [text-wrap:balance] md:text-5xl">
            {saludo()}, {yo.name.split(' ')[0]}
          </h1>
          <p className="mt-2 max-w-lg text-white/90 md:text-lg">{frase}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {/* Vigilancia escanea desde su propio botón, que revisa la salida */}
            {!vigila && (
              <Link to="/escanear" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-oro-400 px-4 py-2 text-sm font-bold text-marca-950 hover:bg-oro-300 md:text-base">
                <ScanLine className="size-5" /> Escanear número de serie
              </Link>
            )}
            <Link to={yo.agency_id ? '/agencia/mia' : '/ubicaciones'} className={`${chip} ${vigila ? '' : 'max-md:hidden'}`}>
              <House className="size-4 text-oro-300" /> {lugar}
            </Link>
            {/* En la computadora esto está en el botón «Nuevo» de arriba */}
            {accionesNuevas(yo).slice(0, 1).map((x) => (
              <Link key={x.a} to={x.a} className={`${chip} md:hidden`}>
                <span className="text-oro-300">{x.icono}</span> {x.nombre} nuevo
              </Link>
            ))}
          </div>
        </div>
      </header>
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
    </div>
  );
}

/** Lo que cada puesto abre a diario, a un toque. */
function MasUsadas() {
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
            <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1">
              {a.cifras.map(([n, k]) => (
                <span key={n}>
                  <span className="block text-2xl font-extrabold tabular-nums">{k}</span>
                  <span className="block text-xs text-white/80">{n}</span>
                </span>
              ))}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
