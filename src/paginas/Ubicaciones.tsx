import { CarFront, Navigation, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { enlaceComoLlegar, enlaceWaze, TIPOS_UBICACION, type TipoUbicacion } from '../../shared/mapas';
import type { Agencia } from '../../shared/tipos';
import { api } from '../api';
import { COLOR_TIPO, IconoUbicacion, MapaUbicaciones, nombreTipo } from '../componentes/Ubicaciones';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { refrescarAgencias } from '../datos';
import { useSesion } from '../sesion';
import { enlaceLugar, useDatos } from '../util';

export function BotonesLlegar({ lugar, chico }: { lugar: { lat: number | null; lng: number | null }; chico?: boolean }) {
  if (lugar.lat === null || lugar.lng === null) return null;
  const p = { lat: lugar.lat, lng: lugar.lng };
  const clase = chico ? 'btn-secundario px-3 py-1.5 text-xs' : 'btn-secundario';
  return (
    <>
      <a href={enlaceComoLlegar(p)} target="_blank" rel="noreferrer" className={clase}>
        <Navigation className="size-4 text-marca-700" /> Cómo llegar
      </a>
      <a href={enlaceWaze(p)} target="_blank" rel="noreferrer" className={clase}>
        Waze
      </a>
    </>
  );
}

function Conteos({ a }: { a: Agencia }) {
  const partes = [
    { n: a.carros ?? 0, t: (a.carros ?? 0) === 1 ? 'carro' : 'carros', c: 'text-slate-900' },
    { n: a.disponibles ?? 0, t: 'disponibles', c: 'text-exito-700' },
    { n: a.en_taller ?? 0, t: 'en taller', c: 'text-orange-700' },
    { n: a.llegando ?? 0, t: 'llegando', c: 'text-violet-700' },
  ].filter((p, i) => i === 0 || p.n > 0);
  return (
    <p className="flex flex-wrap gap-x-3 text-sm">
      {partes.map((p) => (
        <span key={p.t} className={p.c}>
          <b className="tabular-nums">{p.n}</b> {p.t}
        </span>
      ))}
    </p>
  );
}

function Tarjeta({ a, elegida, elegir }: { a: Agencia; elegida: boolean; elegir: () => void }) {
  const { puede } = useSesion();
  return (
    <article
      id={`ubic-${a.id}`}
      className={`tarjeta p-4 transition ${elegida ? 'border-exito-500 ring-2 ring-exito-200' : ''} ${a.active ? '' : 'opacity-60'}`}
      onClick={elegir}
    >
      <div className="flex items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${COLOR_TIPO[a.kind]}`}>
          <IconoUbicacion tipo={a.kind} className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold text-slate-900">
              {a.name}
              {!a.active && <span className="ml-1.5 text-xs font-medium text-slate-500">(quitado)</span>}
            </h3>
            <span className="shrink-0 text-xs font-medium text-slate-500">{nombreTipo(a.kind)}</span>
          </div>
          {a.address && <p className="text-sm text-slate-600">{a.address}</p>}
          {a.notes && <p className="text-xs text-slate-500">{a.notes}</p>}
          {a.phone && <p className="text-sm text-slate-600">Tel. {a.phone}</p>}
          <div className="mt-2">
            <Conteos a={a} />
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
        <Link to={enlaceLugar(a)} className="btn-primario px-3 py-1.5 text-xs">
          <CarFront className="size-4" /> Ver sus carros
        </Link>
        <BotonesLlegar lugar={a} chico />
        {a.lat === null && <span className="self-center text-xs text-amber-700">Sin ubicación en el mapa</span>}
        {puede('agencias.gestionar') && (
          <Link to={`/ubicaciones/${a.id}/editar`} className="btn px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100">
            <Pencil className="size-3.5" /> {a.active ? 'Cambiar nombre o datos' : 'Volver a ponerlo'}
          </Link>
        )}
        {!!a.active && puede('agencias.gestionar') && (
          <Link to={`/ubicaciones/${a.id}/editar#quitar`} className="btn px-3 py-1.5 text-xs text-red-700 hover:bg-red-50" aria-label={`Quitar ${a.name}`}>
            <Trash2 className="size-3.5" /> Quitar
          </Link>
        )}
      </div>
    </article>
  );
}

export function Ubicaciones() {
  const { puede } = useSesion();
  const { datos, error, cargando, recargar } = useDatos(
    async () => {
      const d = await api<Agencia[]>('/agencias');
      refrescarAgencias().catch(() => {});
      return d;
    },
    [],
    30_000,
  );
  const [tipo, setTipo] = useState<'' | TipoUbicacion>('');
  const [elegida, setElegida] = useState<string | null>(null);

  if (cargando && !datos) return <Cargando />;
  if (error && !datos) return <MensajeError texto={error} reintentar={() => recargar()} />;
  const todas = datos ?? [];
  const lista = todas.filter((a) => !tipo || a.kind === tipo);
  const activas = lista.filter((a) => a.active);
  const quitadas = lista.filter((a) => !a.active);

  function elegir(id: string) {
    setElegida(id);
    document.getElementById(`ubic-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  return (
    <div className="space-y-4">
      <Encabezado
        titulo="Agencias y talleres"
        subtitulo="Dónde está cada lugar del grupo y cuántos carros tiene ahora."
        acciones={
          puede('agencias.gestionar') && (
            <Link to="/ubicaciones/nueva" className="btn-primario">
              <Plus className="size-4" /> <span className="hidden sm:inline">Agregar agencia o taller</span>
              <span className="sm:hidden">Agregar</span>
            </Link>
          )
        }
      />

      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {[{ valor: '' as const, plural: 'Todos' }, ...TIPOS_UBICACION].map((t) => {
          const n = t.valor ? todas.filter((a) => a.kind === t.valor && a.active).length : todas.filter((a) => a.active).length;
          if (t.valor && !n) return null;
          return (
            <button
              key={t.valor}
              onClick={() => setTipo(t.valor)}
              className={`h-9 shrink-0 rounded-full px-3 text-sm font-medium ring-1 ring-inset ${
                tipo === t.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {t.plural} <span className="opacity-70">{n}</span>
            </button>
          );
        })}
      </div>

      <MapaUbicaciones ubicaciones={activas} seleccion={elegida} alElegir={elegir} className="h-[52vh] min-h-72 md:h-[440px]" />
      <p className="-mt-2 text-xs text-slate-500">
        El número verde son los carros que están ahí; el morado, los que van en camino hacia ese lugar.
      </p>

      <div className="grid gap-2.5 md:grid-cols-2">
        {activas.map((a) => (
          <Tarjeta key={a.id} a={a} elegida={a.id === elegida} elegir={() => setElegida(a.id)} />
        ))}
      </div>
      {quitadas.length > 0 && (
        <details className="tarjeta p-4">
          <summary className="cursor-pointer font-semibold text-slate-900">
            Lugares quitados <span className="font-normal text-slate-500">{quitadas.length}</span>
          </summary>
          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            {quitadas.map((a) => (
              <Tarjeta key={a.id} a={a} elegida={false} elegir={() => {}} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
