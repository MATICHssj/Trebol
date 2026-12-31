// Encontrar un auto por sus placas y hacer ahí mismo lo que toca: darle salida, entrada, tomar sus llaves…
import { BadgeDollarSign, CalendarPlus, Check, Key, ShieldCheck, Search, ShieldAlert, Truck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { tipoMesa } from '../../shared/mesa';
import { motivoNoConfirmar, motivoNoPrecio } from '../../shared/reglas';
import type { Carro } from '../../shared/tipos';
import { api } from '../api';
import { puedeUbicar } from '../carro/Secciones';
import { useSesion } from '../sesion';
import { tituloCarro, useDebounce } from '../util';
import { FotoCarro, InsigniaEstado, MensajeError } from './ui';

/** Lo que esta persona puede hacer ahora con el auto. La primera es la principal. */
function useAccionesDe() {
  const { yo, puede, usa } = useSesion();
  return (c: Carro): { a: string; nombre: string; icono: ReactNode }[] => {
    if (!yo) return [];
    if (tipoMesa(yo) === 'vigilancia') return c.delivered_at ? [] : [{ a: `/caseta?auto=${c.id}`, nombre: 'Revisar su salida', icono: <ShieldCheck className="size-4" /> }];
    if (c.delivered_at) return [];
    const t = c.transito;
    const hacer = (x: string) => `/carros/${c.id}?hacer=${x}`;
    return [
      ...(t ? (!motivoNoConfirmar(yo, t) ? [{ a: hacer('llegada'), nombre: 'Dar entrada', icono: <Check className="size-4" /> }] : []) : puede('carros.mover') ? [{ a: hacer('salida'), nombre: 'Dar salida', icono: <Truck className="size-4" /> }] : []),
      ...(!t && puedeUbicar(yo.permissions) ? [{ a: hacer('llaves'), nombre: 'Llaves', icono: <Key className="size-4" /> }] : []),
      ...(usa('citas') && puede('carros.vender') && c.status !== 'vendido' ? [{ a: hacer('cita'), nombre: 'Cita', icono: <CalendarPlus className="size-4" /> }] : []),
      ...(!motivoNoPrecio(yo, c) ? [{ a: hacer('precio'), nombre: 'Precio', icono: <BadgeDollarSign className="size-4" /> }] : []),
      ...(usa('danos') && ['carros.mover', 'carros.editar', 'carros.vender'].some((p) => (yo.permissions as string[]).includes(p)) ? [{ a: hacer('dano'), nombre: 'Golpe', icono: <ShieldAlert className="size-4" /> }] : []),
    ];
  };
}

/** Busca mientras se escribe: bastan unas letras o números de las placas. `alEnviar` recibe lo escrito al tocar Buscar. */
export function PorPlacas({ alEnviar, enfocar }: { alEnviar: (codigo: string) => void; enfocar?: boolean }) {
  const { yo } = useSesion();
  const accionesDe = useAccionesDe();
  const [texto, setTexto] = useState('');
  const [r, setR] = useState<{ q: string; autos: Carro[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useDebounce(texto.trim(), 250);
  useEffect(() => {
    setError(null);
    if (q.length < 3) return setR(null);
    let vigente = true;
    api<Carro[]>(`/carros?limite=5&estado=todos&q=${encodeURIComponent(q)}`)
      .then((autos) => vigente && setR({ q, autos }))
      .catch((e) => vigente && (setR(null), setError((e as Error).message)));
    return () => {
      vigente = false;
    };
  }, [q]);
  function enviar(e: FormEvent) {
    e.preventDefault();
    if (texto.trim()) alEnviar(texto.trim());
  }
  return (
    <section aria-label="Buscar por placas">
      <form onSubmit={enviar}>
        <label className="etiqueta" htmlFor="codigo">
          Placas, número de serie o número de inventario
        </label>
        <div className="flex gap-2">
          <input id="codigo" type="search" autoFocus={enfocar} className="entrada text-lg font-bold tracking-wide uppercase placeholder:font-normal placeholder:tracking-normal placeholder:normal-case" autoCapitalize="characters" autoCorrect="off" autoComplete="off" maxLength={60} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej. ABC-123-D" />
          <button className="btn-primario shrink-0 px-4" aria-label="Buscar">
            <Search className="size-4" />
          </button>
        </div>
      </form>
      {error && (
        <div className="mt-2">
          <MensajeError texto={error} />
        </div>
      )}
      {r && (
        <ul className="mt-3 space-y-2" aria-live="polite">
          {r.autos.map((c) => {
            const acciones = accionesDe(c);
            // Con un solo resultado se ofrece todo; con varios, lo principal
            const visibles = r.autos.length === 1 ? acciones : acciones.slice(0, 1);
            const espera = yo && c.transito && tipoMesa(yo) !== 'vigilancia' ? motivoNoConfirmar(yo, c.transito) : null;
            return (
              <li key={c.id} className="tarjeta p-3">
                <Link to={`/carros/${c.id}`} className="flex items-center gap-3">
                  <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-12 w-16 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-slate-900">{tituloCarro(c)}</b>
                    <span className="block truncate text-sm text-slate-600">
                      {[c.color, c.delivered_at ? 'entregado a su dueño' : c.transito ? `en camino a ${c.transito.to_agency_name}` : c.agency_name].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    {c.plates && <span className="rounded-md border border-slate-400 bg-white px-1.5 py-0.5 text-[13px] font-extrabold tracking-wide text-slate-900">{c.plates}</span>}
                    <InsigniaEstado estado={c.status} />
                  </span>
                </Link>
                {espera && <p className="mt-2 text-sm text-slate-600">{espera}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {visibles.map((x, i) => (
                    <Link key={x.nombre} to={x.a} className={`${i ? 'btn-secundario' : 'btn-primario'} px-3 py-2 text-sm`}>
                      {x.icono} {x.nombre}
                    </Link>
                  ))}
                  <Link to={`/carros/${c.id}`} className="btn-secundario px-3 py-2 text-sm">
                    Ver todo
                  </Link>
                </div>
              </li>
            );
          })}
          {!r.autos.length && <li className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">Ningún auto coincide con «{r.q}». Toca Buscar para revisarlo como número de serie o placas nuevas.</li>}
        </ul>
      )}
    </section>
  );
}
