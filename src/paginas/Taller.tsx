import { CalendarClock, Check, MapPin, Pencil, Plus, ShieldAlert, Truck, Wrench } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { tipoMesa } from '../../shared/mesa';
import type { OrdenTaller } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, Pestanas, PieFormulario, useEnviar } from '../apoyo';
import { Promesa } from '../carro/Secciones';
import { ModalCerrarOrden, ModalOrden } from '../componentes/ModalesTaller';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useSesion } from '../sesion';
import { precio, useDatos } from '../util';

/** Todas las órdenes de taller de mis agencias. */
export function Taller() {
  const { yo, puede, puedeCarro } = useSesion();
  const deTaller = !!yo && tipoMesa(yo) === 'taller';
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
      <Encabezado titulo="Taller" subtitulo={deTaller ? 'Lo que hay que hacerle a cada auto y a dónde regresa.' : 'Qué se le está haciendo a cada auto, en dónde y para cuándo lo prometieron. Las órdenes se abren desde la ficha del auto.'} />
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
        <Vacio icono={<Wrench className="size-7" />} titulo={ver === 'abiertas' ? 'Ningún auto en el taller' : 'Todavía no hay órdenes terminadas'} texto={deTaller ? 'Aquí aparecen los autos que te mandan las agencias.' : 'Abre la ficha de un auto y toca «Nueva orden» en la sección Taller.'} />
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
                  {g.map((o) => deTaller && o.status === 'abierta' ? <OrdenDeTaller key={o.id} o={o} hecho={() => recargar(true)} /> : (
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
                        {o.status === 'abierta' && o.tasks.length > 1 && <span className="block text-[13px] text-slate-500">{o.tasks.filter((x) => x.at).length} de {o.tasks.length} cosas listas</span>}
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

/** Una orden como la ve el taller: dónde está el auto, la lista de cosas por hacer, para cuándo y a dónde regresa. */
export function OrdenDeTaller({ o, hecho }: { o: OrdenTaller; hecho: () => void }) {
  const { yo, usa } = useSesion();
  const { enviando, error, enviar } = useEnviar();
  const [nueva, setNueva] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [cerrar, setCerrar] = useState<OrdenTaller | null>(null);
  const faltan = o.tasks.filter((x) => !x.at).length;
  const aqui = o.car_agency_id === o.agency_id && !o.car_to_agency_id;
  const viene = !!o.car_to_agency_id && o.car_to_agency_id === o.agency_id;
  const avance = (body: object) => enviar(() => api(`/taller/${o.id}/avance`, { body })).then((ok) => (ok && hecho(), ok));
  return (
    <li className="tarjeta flex flex-col p-3.5">
      <Link to={`/carros/${o.car_id}`} className="flex gap-3">
        <FotoCarro fotoId={o.car_cover} color={o.car_color} className="h-14 w-20 shrink-0 rounded-lg" />
        <span className="min-w-0 flex-1">
          <b className="block truncate text-slate-900">{o.car_label}</b>
          <span className="block truncate text-[13px] text-slate-600">{[o.car_color, o.car_plates ?? o.car_stock].filter(Boolean).join(' · ')}</span>
          <Promesa orden={o} />
        </span>
      </Link>
      <p className={`mt-2.5 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-semibold ${aqui ? 'bg-exito-50 text-exito-800' : viene ? 'bg-violet-50 text-violet-800' : 'bg-slate-100 text-slate-700'}`}>
        {viene ? <Truck className="size-4 shrink-0" /> : <MapPin className="size-4 shrink-0" />}
        <span className="min-w-0 flex-1">{aqui ? `Aquí, en ${o.shop}` : viene ? `Viene en camino a ${o.shop}` : o.car_to_agency_id ? 'Va en camino a otro lugar' : `Todavía está en ${o.car_place ?? 'la agencia'}`}</span>
        {viene && (
          <button className="btn-primario px-2.5 py-1 text-xs" disabled={enviando} onClick={() => enviar(() => api(`/carros/${o.car_id}/llegada`, { body: {} })).then((ok) => ok && hecho())}>
            Ya llegó
          </button>
        )}
      </p>
      <div className="mt-3 mb-1 flex items-baseline justify-between text-sm font-bold text-slate-900">
        Cosas por hacer
        <span className="text-[13px] font-semibold text-slate-500 tabular-nums">
          {o.tasks.length - faltan} de {o.tasks.length}
        </span>
      </div>
      <ul>
        {o.tasks.map((x) => (
          <li key={x.n}>
            <button role="checkbox" aria-checked={!!x.at} disabled={enviando} onClick={() => avance({ tarea: x.n, hecha: !x.at })} className="flex w-full items-start gap-2.5 rounded-lg py-2 text-left hover:bg-slate-50">
              <span className={`mt-px grid size-6 shrink-0 place-items-center rounded-md ring-1 ring-inset ${x.at ? 'bg-exito-600 text-white ring-exito-600' : 'bg-white ring-slate-400'}`}>{x.at && <Check className="size-4" />}</span>
              <span className={`text-[15px] ${x.at ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{x.n}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-1 mb-3 flex flex-wrap gap-x-4 gap-y-2 text-[13px] font-semibold text-marca-700">
        <button className="inline-flex items-center gap-1 py-1" onClick={() => setNueva('')}><Plus className="size-4" /> Falta algo más</button>
        <button className="inline-flex items-center gap-1 py-1" onClick={() => setFecha(o.promised_on ?? diaMx())}><CalendarClock className="size-4" /> Cambiar fecha</button>
        {usa('danos') && <Link className="inline-flex items-center gap-1 py-1" to={`/carros/${o.car_id}?hacer=dano`}><ShieldAlert className="size-4" /> Anotar golpe</Link>}
      </div>
      {error && nueva === null && fecha === null && <MensajeError texto={error} />}
      <div className="mt-auto border-t border-slate-100 pt-3">
        <p className="mb-2 text-[13px] text-slate-600">
          Al terminar regresa a <b className="text-slate-900">{o.car_home ?? 'su agencia'}</b>.
        </p>
        <button className="btn-primario w-full" disabled={faltan > 0 || !aqui} onClick={() => setCerrar(o)}>
          <Check className="size-4" /> {!aqui ? 'Todavía no llega' : faltan ? `Ya quedó (${faltan === 1 ? 'falta 1' : `faltan ${faltan}`})` : 'Ya quedó'}
        </button>
      </div>
      <Modal titulo="Falta algo más" abierto={nueva !== null} cerrar={() => setNueva(null)}>
        <form className="space-y-4" onSubmit={async (e) => (e.preventDefault(), (await avance({ nueva })) && setNueva(null))}>
          <Campo etiqueta="¿Qué más hay que hacerle?" ayuda="Le avisamos a quien mandó el auto.">
            <input className="entrada" required autoFocus maxLength={120} value={nueva ?? ''} onChange={(e) => setNueva(e.target.value)} placeholder="Ej. Cambiar soporte del motor" />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setNueva(null)} boton="Agregar" />
        </form>
      </Modal>
      <Modal titulo="¿Para cuándo queda?" abierto={fecha !== null} cerrar={() => setFecha(null)}>
        <form className="space-y-4" onSubmit={async (e) => (e.preventDefault(), (await avance({ promised_on: fecha })) && setFecha(null))}>
          <Campo etiqueta="Fecha" ayuda="Le avisamos a quien mandó el auto.">
            <input className="entrada" type="date" required min={diaMx()} value={fecha ?? ''} onChange={(e) => setFecha(e.target.value)} />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setFecha(null)} boton="Guardar" />
        </form>
      </Modal>
      {yo && <ModalCerrarOrden orden={cerrar} cerrar={() => setCerrar(null)} hecho={() => (setCerrar(null), hecho())} />}
    </li>
  );
}
