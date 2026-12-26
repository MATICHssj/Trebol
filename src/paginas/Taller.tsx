import { Check, Pencil, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { OrdenTaller } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, Pestanas } from '../apoyo';
import { Promesa } from '../carro/Secciones';
import { ModalCerrarOrden, ModalOrden } from '../componentes/ModalesTaller';
import { Cargando, Encabezado, FotoCarro, MensajeError, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { precio, useDatos } from '../util';

/** Todas las órdenes de taller de mis agencias. */
export function Taller() {
  const { puede, puedeCarro } = useSesion();
  const [ver, setVer] = useState<'abiertas' | 'cerradas'>('abiertas');
  const [editar, setEditar] = useState<OrdenTaller | null>(null);
  const [cerrar, setCerrar] = useState<OrdenTaller | null>(null);
  const { datos, error, cargando, recargar } = useDatos(() => api<OrdenTaller[]>(`/taller?estado=${ver}`), [ver], 30_000);
  const hoy = diaMx();
  const lista = datos ?? [];
  const tarde = lista.filter((o) => o.promised_on && o.promised_on < hoy);
  const grupos: [string, OrdenTaller[]][] =
    ver === 'cerradas'
      ? [['', lista]]
      : [
          ['Ya debían estar listos', tarde],
          ['En proceso', lista.filter((o) => !tarde.includes(o))],
        ];
  const total = lista.reduce((s, o) => s + (o.final_cost ?? o.estimate ?? 0), 0);
  const fin = () => {
    setEditar(null);
    setCerrar(null);
    recargar(true);
  };
  return (
    <div>
      <Encabezado titulo="Taller" subtitulo="Qué se le está haciendo a cada auto, en dónde y para cuándo lo prometieron. Las órdenes se abren desde la ficha del auto." />
      <Pestanas
        valor={ver}
        elegir={setVer}
        opciones={[
          { valor: 'abiertas', nombre: 'Abiertas' },
          { valor: 'cerradas', nombre: 'Terminadas' },
        ]}
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : !lista.length ? (
        <Vacio icono={<Wrench className="size-7" />} titulo={ver === 'abiertas' ? 'Ningún auto en el taller' : 'Todavía no hay órdenes terminadas'} texto="Abre la ficha de un auto y toca «Nueva orden» en la sección Taller." />
      ) : (
        <div className="space-y-5">
          {total > 0 && (
            <p className="text-sm text-slate-600">
              {lista.length} {lista.length === 1 ? 'orden' : 'órdenes'} por <b className="text-slate-900">{precio(total)}</b>
              {ver === 'abiertas' ? ' según lo presupuestado' : ''}.
            </p>
          )}
          {grupos
            .filter(([, g]) => g.length)
            .map(([titulo, g]) => (
              <section key={titulo}>
                {titulo && <h2 className={`mb-2 text-sm font-bold ${titulo.startsWith('Ya') ? 'text-red-700' : 'text-slate-700'}`}>{titulo}</h2>}
                <ul className="grid gap-2 md:grid-cols-2">
                  {g.map((o) => (
                    <li key={o.id} className="tarjeta p-3">
                      <Link to={`/carros/${o.car_id}`} className="flex gap-3">
                        <FotoCarro fotoId={o.car_cover} color={o.car_color} className="h-14 w-20 shrink-0 rounded-lg" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-slate-900">{o.car_label}</span>
                          <span className="block truncate text-xs text-slate-500">{[o.car_color, o.car_plates ?? o.car_stock].filter(Boolean).join(' · ')}</span>
                          <Promesa orden={o} />
                        </span>
                      </Link>
                      <p className="mt-2 text-sm text-slate-700">
                        <b>{o.shop}:</b> {o.work}
                      </p>
                      <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2">
                        <span className="mr-auto text-sm font-semibold text-slate-800">{precio(o.final_cost ?? o.estimate) ?? ''}</span>
                        {o.status === 'abierta' && puedeCarro('carros.editar', o.car_condition) && (
                          <button className="btn-secundario px-3 py-1.5 text-xs" onClick={() => setEditar(o)}>
                            <Pencil className="size-3.5" /> Cambiar
                          </button>
                        )}
                        {o.status === 'abierta' && (puede('carros.editar') || puede('carros.mover')) && (
                          <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setCerrar(o)}>
                            <Check className="size-3.5" /> Ya quedó
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
      <ModalOrden abierto={!!editar} orden={editar} cerrar={() => setEditar(null)} hecho={fin} />
      <ModalCerrarOrden orden={cerrar} cerrar={() => setCerrar(null)} hecho={fin} />
    </div>
  );
}
