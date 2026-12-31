// Barra de arriba en la computadora: buscar un auto o un cliente desde cualquier pantalla y empezar algo nuevo.
import { CalendarPlus, CarFront, ClipboardCheck, Contact, Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Prospecto } from '../../shared/clientes';
import { normalizar } from '../../shared/texto';
import { agregaAutos } from '../../shared/reglas';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { veClientes } from '../secciones';
import { useSesion, type Yo } from '../sesion';
import { nombreEstado, tituloCarro, useDebounce } from '../util';
import { FotoCarro } from './ui';

/** Se cierra al tocar afuera, con Escape o al cambiar de pantalla. */
export function useMenu<T extends HTMLElement>() {
  const caja = useRef<T>(null);
  const [abierto, setAbierto] = useState(false);
  const { key } = useLocation();
  useEffect(() => setAbierto(false), [key]);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false);
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAbierto(false);
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);
  return { caja, abierto, setAbierto };
}

/** Lo que cada quien puede empezar con un toque. */
export function accionesNuevas(yo: Yo): { a: string; nombre: string; icono: ReactNode }[] {
  const usa = (m: string) => !yo.apagados.includes(m);
  const clientes = veClientes(yo);
  return [
    ...(clientes && usa('prospectos') ? [{ a: '/prospectos?nuevo=1', nombre: 'Cliente', icono: <Contact className="size-4" /> }] : []),
    ...(clientes && usa('citas') ? [{ a: '/citas?nuevo=1', nombre: 'Cita', icono: <CalendarPlus className="size-4" /> }] : []),
    ...((clientes || yo.permissions.includes('carros.agregar')) && usa('avaluos') ? [{ a: '/avaluos?nuevo=1', nombre: 'Avalúo', icono: <ClipboardCheck className="size-4" /> }] : []),
    ...(agregaAutos(yo.permissions) ? [{ a: '/carros/nuevo', nombre: 'Auto', icono: <CarFront className="size-4" /> }] : []),
  ];
}

export function BotonNuevo() {
  const { yo } = useSesion();
  const { caja, abierto, setAbierto } = useMenu<HTMLDivElement>();
  const acciones = yo ? accionesNuevas(yo) : [];
  if (!acciones.length) return null;
  return (
    <div className="relative shrink-0" ref={caja}>
      <button className="btn-primario" aria-expanded={abierto} aria-haspopup="menu" onClick={() => setAbierto(!abierto)}>
        <Plus className="size-4" /> Nuevo
      </button>
      {abierto && (
        <div role="menu" className="absolute right-0 z-50 mt-1 w-48 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-200">
          {acciones.map((x) => (
            <Link key={x.a} role="menuitem" to={x.a} className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50">
              <span className="text-marca-700">{x.icono}</span> {x.nombre}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function BuscadorGeneral() {
  const { yo, usa } = useSesion();
  const navegar = useNavigate();
  const { caja, abierto, setAbierto } = useMenu<HTMLDivElement>();
  const [q, setQ] = useState('');
  const [r, setR] = useState<{ q: string; autos: Carro[]; clientes: Prospecto[] } | null>(null);
  const t = useDebounce(q.trim(), 250);
  const clientes = !!yo && veClientes(yo) && usa('prospectos');
  useEffect(() => {
    if (t.length < 2) return setR(null);
    let vigente = true;
    Promise.all([
      api<Carro[]>(`/carros?limite=6&q=${encodeURIComponent(t)}`),
      clientes ? api<{ lista: Prospecto[] }>('/prospectos') : Promise.resolve({ lista: [] as Prospecto[] }),
    ])
      .then(([autos, p]) => {
        const n = normalizar(t);
        if (vigente) setR({ q: t, autos, clientes: p.lista.filter((l) => normalizar(`${l.client_name} ${l.client_phone ?? ''}`).includes(n)).slice(0, 5) });
      })
      .catch(() => vigente && setR(null));
    return () => {
      vigente = false;
    };
  }, [t, clientes]);
  return (
    <div className="relative min-w-0 flex-1" ref={caja}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) navegar(`/buscar?q=${encodeURIComponent(q.trim())}`);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
        <input
          className="h-11 w-full rounded-xl bg-slate-100 pr-3 pl-10 text-[15px] text-slate-900 outline-none placeholder:text-slate-500 focus:bg-white focus:ring-2 focus:ring-marca-500"
          type="search"
          value={q}
          onFocus={() => setAbierto(true)}
          onChange={(e) => (setQ(e.target.value), setAbierto(true))}
          placeholder={clientes ? 'Buscar por placas, modelo o cliente' : 'Buscar por placas, modelo o número'}
          aria-label="Buscar en toda la app"
        />
      </form>
      {abierto && r && (
        <div className="absolute inset-x-0 z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-2xl bg-white py-2 shadow-xl ring-1 ring-slate-200">
          {r.clientes.length > 0 && <p className="px-4 py-1 text-xs font-semibold text-slate-500">Clientes</p>}
          {r.clientes.map((l) => (
            <Link key={l.id} to={`/prospectos/${l.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50">
              <Contact className="size-5 shrink-0 text-marca-700" />
              <span className="min-w-0">
                <b className="block truncate text-sm text-slate-900">{l.client_name}</b>
                <span className="block truncate text-xs text-slate-500">{[l.client_phone, l.car_label ?? l.want].filter(Boolean).join(' · ')}</span>
              </span>
            </Link>
          ))}
          {r.autos.length > 0 && <p className="px-4 py-1 text-xs font-semibold text-slate-500">Autos</p>}
          {r.autos.map((c) => (
            <Link key={c.id} to={`/carros/${c.id}`} className="flex items-center gap-3 px-4 py-2 hover:bg-slate-50">
              <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-9 w-12 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm text-slate-900">{tituloCarro(c)}</b>
                <span className="block truncate text-xs text-slate-500">{[c.color, c.plates ?? c.stock_number, c.transito ? `en camino a ${c.transito.to_agency_name}` : c.agency_name].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="shrink-0 text-xs text-slate-600">{nombreEstado(c.status)}</span>
            </Link>
          ))}
          {!r.autos.length && !r.clientes.length && <p className="px-4 py-3 text-sm text-slate-600">Nada coincide con «{r.q}».</p>}
          {r.autos.length > 0 && (
            <Link to={`/buscar?q=${encodeURIComponent(r.q)}`} className="block px-4 pt-2 pb-1 text-sm font-semibold text-marca-700">
              Ver todos en el inventario
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
