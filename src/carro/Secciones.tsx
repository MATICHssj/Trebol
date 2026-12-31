// Lo que se lleva de cada auto además de su ficha: lugar y llaves, prueba de manejo, cotizar y agendar, entrega,
// papeles, taller, costos y ganancia.
import { CalendarPlus, Calculator, Check, ChevronRight, CircleAlert, CircleCheck, Clock, FileText, Gauge, Key, LoaderCircle, PackageCheck, ParkingSquare, Pencil, Plus, Sparkles, Trash2, Undo2, Wallet, Wrench } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { diasEntre, DIAS_AVISO_PAPEL, ENTREGA, ESTADOS_PAPEL, GASTOS, MINUTOS_PRUEBA, nombreGasto, papelesDe, type EstadoPapel, type TipoPapel } from '../../shared/operacion';
import { nombreEtapa } from '../../shared/control';
import { administraPersonal } from '../../shared/roles';
import type { CarroDetalle, Expediente, OrdenTaller, Papel } from '../../shared/tipos';
import { api } from '../api';
import { Contacto, diaCercano, diaCorto, diaMx, horaMx, Opciones, PieFormulario, useEnviar } from '../apoyo';
import { ModalCerrarOrden, ModalOrden } from '../componentes/ModalesTaller';
import { ModalCita } from '../componentes/ModalCita';
import { Campo, EnlacePersona, MensajeError, Modal, useConfirmar } from '../componentes/ui';
import { ModalEtapa } from '../paginas/Preparacion';
import { useDirectorio } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, horasDesde, precio, tituloCarro } from '../util';
import { Firma } from './Firma';

export interface PropsSeccion {
  carro: CarroDetalle;
  exp: Expediente | null;
  alCambiar: () => void;
}

function Seccion({ icono, titulo, extra, children }: { icono: ReactNode; titulo: string; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="tarjeta p-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-slate-500">{icono}</span>
        <h2 className="flex-1 font-semibold text-slate-900">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

const Mas = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="btn-secundario px-3 py-1.5 text-xs">
    <Plus className="size-3.5" /> {children}
  </button>
);

export const puedeUbicar = (p: string[]) => ['carros.mover', 'carros.vender', 'carros.editar'].some((x) => p.includes(x));

// ---------------------------------------------------------------------------
// Lugar en el patio y llaves

export function LugarYLlaves({ carro: c, alCambiar, abierto }: Omit<PropsSeccion, 'exp'> & { abierto?: boolean }) {
  const { yo } = useSesion();
  const personas = useDirectorio();
  const { enviando, error, setError, enviar } = useEnviar();
  const [modal, setModal] = useState<'lugar' | 'llaves' | null>(abierto && yo && puedeUbicar(yo.permissions) && !c.transito ? 'llaves' : null);
  const [lugar, setLugar] = useState('');
  const [llaves, setLlaves] = useState({ quien: yo && c.key_holder_id === yo.id ? 'sitio' : 'yo', persona: '', sitio: c.key_place && !c.key_holder_id ? c.key_place : 'Tablero de llaves' });
  if (!yo || c.delivered_at) return null;
  const puede = puedeUbicar(yo.permissions) && !c.transito;
  const mias = c.key_holder_id === yo.id;
  const abrir = (m: 'lugar' | 'llaves') => {
    setError(null);
    setLugar(c.spot ?? '');
    setLlaves({ quien: mias ? 'sitio' : 'yo', persona: '', sitio: c.key_place && !c.key_holder_id ? c.key_place : 'Tablero de llaves' });
    setModal(m);
  };
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar(() =>
      modal === 'lugar'
        ? api(`/carros/${c.id}/lugar`, { method: 'PUT', body: { spot: lugar } })
        : api(`/carros/${c.id}/llaves`, { body: llaves.quien === 'sitio' ? { place: llaves.sitio } : { user_id: llaves.quien === 'yo' ? yo!.id : llaves.persona } }),
    );
    if (ok) {
      setModal(null);
      alCambiar();
    }
  }
  const celda = 'flex min-w-0 items-center gap-3 p-3 text-left';
  const contenidoLugar = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-marca-50 text-marca-700">
        <ParkingSquare className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-500">Lugar en el patio</span>
        <span className={`block truncate text-[15px] ${c.spot ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>{c.transito ? 'Va en camino' : (c.spot ?? 'Sin anotar')}</span>
      </span>
    </>
  );
  const contenidoLlaves = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-oro-100 text-oro-700">
        <Key className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium text-slate-500">Llaves</span>
        <span className={`block truncate text-[15px] ${c.key_holder_name || c.key_place ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
          {mias ? 'Las traes tú' : c.key_holder_name ? `Las trae ${c.key_holder_name}` : (c.key_place ?? 'Sin anotar')}
        </span>
        {c.key_at && (c.key_holder_name || c.key_place) && <span className="block text-xs text-slate-500">{hace(c.key_at)}</span>}
      </span>
    </>
  );
  return (
    <section className="tarjeta grid grid-cols-2 divide-x divide-slate-100 overflow-hidden">
      {puede ? (
        <button className={`${celda} hover:bg-slate-50`} onClick={() => abrir('lugar')} aria-label="Cambiar el lugar en el patio">
          {contenidoLugar}
        </button>
      ) : (
        <div className={celda}>{contenidoLugar}</div>
      )}
      {puede ? (
        <button className={`${celda} hover:bg-slate-50`} onClick={() => abrir('llaves')} aria-label="Cambiar quién tiene las llaves">
          {contenidoLlaves}
        </button>
      ) : (
        <div className={celda}>{contenidoLlaves}</div>
      )}
      <Modal titulo={modal === 'lugar' ? '¿Dónde está estacionado?' : '¿Quién tiene las llaves?'} abierto={!!modal} cerrar={() => setModal(null)}>
        <form onSubmit={guardar} className="space-y-3">
          {modal === 'lugar' ? (
            <Campo etiqueta="Cajón, fila o zona" ayuda="Déjalo vacío para quitarlo. Se borra solo cuando el auto cambia de agencia.">
              <input className="entrada" autoFocus value={lugar} onChange={(e) => setLugar(e.target.value)} placeholder="Ej. Fila B, cajón 12" maxLength={40} />
            </Campo>
          ) : (
            <>
              <Opciones
                valor={llaves.quien}
                opciones={[
                  { valor: 'yo', nombre: 'Yo las tengo' },
                  { valor: 'persona', nombre: 'Otra persona' },
                  { valor: 'sitio', nombre: 'Guardadas' },
                ]}
                elegir={(quien) => setLlaves({ ...llaves, quien })}
              />
              {llaves.quien === 'persona' && (
                <Campo etiqueta="¿Quién?">
                  <select className="entrada" required value={llaves.persona} onChange={(e) => setLlaves({ ...llaves, persona: e.target.value })}>
                    <option value="" disabled>
                      Elegir…
                    </option>
                    {personas
                      .filter((p) => p.id !== yo.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.agency_name ? ` · ${p.agency_name}` : ''}
                        </option>
                      ))}
                  </select>
                </Campo>
              )}
              {llaves.quien === 'sitio' && (
                <Campo etiqueta="¿Dónde quedaron?">
                  <input className="entrada" required value={llaves.sitio} onChange={(e) => setLlaves({ ...llaves, sitio: e.target.value })} placeholder="Ej. Tablero de llaves, gancho 8" maxLength={60} />
                </Campo>
              )}
            </>
          )}
          <PieFormulario error={error} enviando={enviando} cancelar={() => setModal(null)} boton="Guardar" />
        </form>
      </Modal>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Prueba de manejo en curso

export function PruebaEnCurso({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { yo, puede } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [nota, setNota] = useState('');
  const { enviando, error, enviar } = useEnviar();
  if (!c.prueba || !yo) return null;
  const larga = horasDesde(c.prueba.out_at) * 60 > MINUTOS_PRUEBA;
  const cita = exp?.citas.find((x) => x.id === c.prueba!.id);
  const vende = puede('carros.vender') || administraPersonal(yo);
  return (
    <section className={`overflow-hidden rounded-2xl border ${larga ? 'border-red-200 bg-red-50' : 'border-sky-200 bg-sky-50'}`}>
      <div className="p-4">
        <div className={`flex items-center gap-2 text-xs font-bold tracking-wider uppercase ${larga ? 'text-red-700' : 'text-sky-800'}`}>
          <Gauge className="size-4" /> Anda en prueba de manejo
        </div>
        <p className="mt-1.5 text-slate-900">
          Lo lleva <EnlacePersona id={c.prueba.seller_id} nombre={c.prueba.seller_name} className="font-bold" />
          {cita && (
            <>
              {' '}
              con <b>{cita.client_name}</b>
            </>
          )}
          . Salió {hace(c.prueba.out_at)}.
        </p>
        {larga && <p className="mt-1 text-sm font-medium text-red-800">Ya pasó más de una hora. Llámale para saber si todo está bien.</p>}
        {cita?.client_phone && (
          <div className="mt-2">
            <Contacto tel={cita.client_phone} />
          </div>
        )}
      </div>
      {vende && (
        <div className="border-t border-black/5 bg-white/60 p-3">
          <button className="btn-primario w-full" onClick={() => setAbierto(true)}>
            <Check className="size-4" /> Ya regresó
          </button>
        </div>
      )}
      <Modal titulo="Regresó de la prueba" abierto={abierto} cerrar={() => setAbierto(false)}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await enviar(() => api(`/citas/${c.prueba!.id}/regreso`, { body: { result: nota } }))) {
              setAbierto(false);
              alCambiar();
            }
          }}
        >
          <Campo etiqueta="¿Qué le pareció al cliente? (opcional)">
            <input className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Le gustó, quiere cotización a 48 meses" maxLength={500} />
          </Campo>
          <p className="text-sm text-slate-600">Las llaves quedan a tu nombre hasta que anotes dónde las dejaste.</p>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setAbierto(false)} boton="Registrar regreso" />
        </form>
      </Modal>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Cotizar, agendar y probar

// ---------------------------------------------------------------------------
// Preparación para la venta

export function PreparacionAuto({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { yo } = useSesion();
  const [abierto, setAbierto] = useState(false);
  if (!yo || !exp || c.delivered_at || (!exp.etapa && (c.condition !== 'seminuevo' || c.status === 'vendido'))) return null;
  const puede = yo.permissions.includes('carros.mover') || yo.permissions.includes('carros.editar');
  if (!exp.etapa && !puede) return null;
  return (
    <section className="tarjeta flex items-center gap-3 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700">
        <Sparkles className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-500">Preparación</span>
        <b className="block truncate text-[15px] text-slate-900">{exp.etapa ? `En ${nombreEtapa(exp.etapa.stage).toLowerCase()}` : exp.listo_desde ? 'Listo para venderse' : 'No está en preparación'}</b>
        {(exp.etapa || exp.listo_desde) && <span className="block text-xs text-slate-500">desde {hace(exp.etapa?.entered_at ?? exp.listo_desde!)}</span>}
      </span>
      {puede && (
        <button className="btn-secundario shrink-0 px-3 py-2 text-sm" onClick={() => setAbierto(true)}>
          {exp.etapa ? 'Cambiar etapa' : 'Preparar'}
        </button>
      )}
      {abierto && <ModalEtapa id={c.id} auto={tituloCarro(c)} actual={exp.etapa?.stage ?? null} cerrar={() => setAbierto(false)} hecho={() => (setAbierto(false), alCambiar())} />}
    </section>
  );
}

export function AccionesVenta({ carro: c, exp, alCambiar, abierto }: PropsSeccion & { abierto?: boolean }) {
  const { yo, puede, usa } = useSesion();
  const [modal, setModal] = useState<'cita' | 'ahora' | null>(abierto ? 'cita' : null);
  if (!yo || (!usa('citas') && !usa('cotizaciones')) || c.status === 'vendido' || !(puede('carros.vender') || administraPersonal(yo))) return null;
  const enPatio = !c.transito && !c.prueba && (c.agency_kind === 'agencia' || c.agency_kind === 'bodega') && c.status !== 'taller';
  const proximas = (usa('citas') ? (exp?.citas ?? []) : []).filter((x) => x.status === 'agendada');
  const boton = 'flex flex-col items-center gap-1.5 rounded-2xl bg-white p-3 text-center text-[13px] leading-tight font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:shadow-md disabled:opacity-40';
  return (
    <section aria-label="Vender este auto">
      <div className="grid grid-flow-col auto-cols-fr gap-2">
        {usa('cotizaciones') && <Link to={`/carros/${c.id}/cotizar`} className={boton}>
          <Calculator className="size-5 text-marca-700" /> Cotizar
        </Link>}
        {usa('citas') && <button className={boton} onClick={() => setModal('cita')}>
          <CalendarPlus className="size-5 text-marca-700" /> Agendar cita
        </button>}
        {usa('citas') && <button className={boton} disabled={!enPatio} onClick={() => setModal('ahora')} title={enPatio ? undefined : 'El auto no está en una agencia en este momento'}>
          <Gauge className="size-5 text-marca-700" /> Prueba de manejo
        </button>}
      </div>
      {(proximas.length > 0 || (usa('cotizaciones') && !!exp?.cotizaciones.length)) && (
        <ul className="tarjeta mt-2 divide-y divide-slate-100 overflow-hidden text-sm">
          {proximas.map((x) => (
            <li key={x.id}>
              <Link to={`/citas?dia=${diaMx(x.starts_at)}`} className="flex items-center gap-2 px-3.5 py-2.5 hover:bg-slate-50">
                <CalendarPlus className="size-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">
                  <b>{x.client_name}</b> · {x.kind === 'prueba' ? 'prueba de manejo' : 'viene a verlo'}
                </span>
                <span className="shrink-0 text-slate-500">
                  {diaCercano(diaMx(x.starts_at)).split(' ').slice(0, 2).join(' ')}, {horaMx(x.starts_at)}
                </span>
              </Link>
            </li>
          ))}
          {usa('cotizaciones') && exp?.cotizaciones.slice(0, 4).map((q) => (
            <li key={q.id}>
              <Link to={`/cotizaciones/${q.id}`} className="flex items-center gap-2 px-3.5 py-2.5 hover:bg-slate-50">
                <Calculator className="size-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1 truncate">
                  <b>{q.client_name}</b> · {q.months ? `${q.months} meses de ${precio(q.monthly)}` : `de contado, ${precio(q.price)}`}
                </span>
                <span className="shrink-0 text-slate-500">{hace(q.created_at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <ModalCita
        abierto={!!modal}
        modo={modal ?? 'cita'}
        carro={c}
        cerrar={() => setModal(null)}
        hecho={() => {
          setModal(null);
          alCambiar();
        }}
      />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Entrega al cliente

export function EntregaAuto({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { yo, puede } = useSesion();
  const { enviando, error, enviar } = useEnviar();
  const { preguntar, dialogo } = useConfirmar();
  const [firmando, setFirmando] = useState(false);
  const [f, setF] = useState({ nombre: '', firma: null as string | null });
  const [trabajando, setTrabajando] = useState<string | null>(null);
  if (c.status !== 'vendido' || !yo) return null;
  const e = exp?.entrega;
  if (!e) {
    return c.delivered_at ? (
      <section className="tarjeta flex items-center gap-3 p-4 text-sm text-slate-700">
        <PackageCheck className="size-5 text-exito-600" /> Ya se entregó a su dueño el {fecha(c.delivered_at)}.
      </section>
    ) : null;
  }
  const items = e.items;
  const listos = ENTREGA.filter((x) => items[x.clave]).length;
  const vende = puede('carros.vender');

  if (e.delivered_at) {
    return (
      <Seccion icono={<PackageCheck className="size-4" />} titulo="Entregado a su dueño">
        {dialogo}
        <p className="text-sm text-slate-700">
          Lo recibió <b>{e.signed_name}</b> el {fecha(e.delivered_at)?.replace(/\.$/, '')}. Lo entregó {e.delivered_by_name ?? 'el asesor'}.
        </p>
        {e.signature && <img src={e.signature} alt={`Firma de ${e.signed_name}`} className="mt-2 h-24 max-w-full rounded-xl bg-white object-contain ring-1 ring-slate-200" />}
        {administraPersonal(yo) && (
          <button
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
            onClick={async () => {
              if (!(await preguntar('Deshacer la entrega', 'El auto vuelve a contar en la agencia y se borra la firma. Úsalo solo si se marcó por error.', 'Deshacer', true))) return;
              if (await enviar(() => api(`/carros/${c.id}/entrega`, { method: 'DELETE' }))) alCambiar();
            }}
          >
            <Undo2 className="size-4" /> Se marcó por error
          </button>
        )}
        {error && <MensajeError texto={error} />}
      </Seccion>
    );
  }

  async function marcar(punto: string) {
    setTrabajando(punto);
    if (await enviar(() => api(`/carros/${c.id}/entrega`, { method: 'PUT', body: { punto, listo: !items[punto] } }))) alCambiar();
    setTrabajando(null);
  }
  return (
    <Seccion
      icono={<PackageCheck className="size-4" />}
      titulo="Lista de entrega"
      extra={
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${listos === ENTREGA.length ? 'bg-exito-100 text-exito-800' : 'bg-amber-100 text-amber-900'}`}>
          {listos} de {ENTREGA.length}
        </span>
      }
    >
      <ul className="space-y-1.5">
        {ENTREGA.map((x) => {
          const hecho = items[x.clave];
          return (
            <li key={x.clave}>
              <button
                type="button"
                disabled={!vende || !!trabajando}
                aria-pressed={!!hecho}
                onClick={() => marcar(x.clave)}
                className={`flex w-full items-start gap-3 rounded-xl p-2.5 text-left ring-1 transition disabled:cursor-default ${hecho ? 'bg-exito-50 ring-exito-200' : 'bg-white ring-slate-200 hover:bg-slate-50'}`}
              >
                <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${hecho ? 'bg-exito-600 text-white' : 'ring-2 ring-slate-300 ring-inset'}`}>
                  {trabajando === x.clave ? <LoaderCircle className="size-3.5 animate-spin" /> : hecho ? <Check className="size-4" /> : null}
                </span>
                <span className="min-w-0">
                  <b className="block text-[15px] text-slate-900">{x.nombre}</b>
                  <span className="block text-xs text-slate-500">{hecho ? `${hecho.by}, ${hace(hecho.at)}` : x.detalle}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="min-w-40 flex-1">
          <span className="etiqueta">Se entrega el</span>
          <input
            type="date"
            className="entrada"
            disabled={!vende}
            min={diaMx()}
            defaultValue={e.scheduled_on ?? ''}
            key={e.scheduled_on ?? 'sin'}
            onChange={async (ev) => {
              const dia = ev.target.value;
              if (dia && dia < diaMx()) return;
              if (await enviar(() => api(`/carros/${c.id}/entrega`, { method: 'PUT', body: { scheduled_on: dia || null } }))) alCambiar();
            }}
          />
        </label>
        {vende && (
          <button className="btn-primario flex-1" disabled={listos < ENTREGA.length} onClick={() => (setF({ nombre: c.reserved_for ?? '', firma: null }), setFirmando(true))}>
            <PackageCheck className="size-4" /> Entregar y firmar
          </button>
        )}
      </div>
      {vende && listos < ENTREGA.length && <p className="mt-2 text-xs text-slate-500">Cuando todo esté listo, el cliente firma aquí mismo con el dedo.</p>}
      {error && !firmando && (
        <div className="mt-2">
          <MensajeError texto={error} />
        </div>
      )}
      <Modal titulo="Entregar el auto" abierto={firmando} cerrar={() => setFirmando(false)}>
        <form
          className="space-y-3"
          onSubmit={async (ev) => {
            ev.preventDefault();
            if (await enviar(() => api(`/carros/${c.id}/entrega`, { body: f }))) {
              setFirmando(false);
              alCambiar();
            }
          }}
        >
          <p className="text-sm text-slate-600">
            <b className="text-slate-900">{tituloCarro(c)}</b> con {ENTREGA.map((x) => x.nombre.toLowerCase()).join(', ')}.
          </p>
          <Campo etiqueta="¿Quién lo recibe? *">
            <input className="entrada" required value={f.nombre} onChange={(ev) => setF({ ...f, nombre: ev.target.value })} maxLength={120} />
          </Campo>
          <div>
            <span className="etiqueta">Firma de recibido *</span>
            <Firma alCambiar={(firma) => setF((x) => ({ ...x, firma }))} />
          </div>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setFirmando(false)} boton="Entregar" desactivado={!f.firma} />
        </form>
      </Modal>
    </Seccion>
  );
}

// ---------------------------------------------------------------------------
// Papeles

const COLOR_PAPEL: Record<string, string> = {
  si: 'bg-exito-100 text-exito-800',
  falta: 'bg-red-100 text-red-800',
  tramite: 'bg-amber-100 text-amber-900',
  no_aplica: 'bg-slate-100 text-slate-600',
};
const NOMBRE_PAPEL: Record<string, string> = Object.fromEntries(ESTADOS_PAPEL.map((e) => [e.valor, e.nombre]));

/** Cómo va un papel: su estado, o «vence en N días» si está por vencer. */
export function InsigniaPapel({ status, expires_on }: { status: string | undefined; expires_on?: string | null }) {
  if (!status) return <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">Sin anotar</span>;
  const dias = status === 'si' && expires_on ? diasEntre(diaMx(), expires_on) : null;
  if (dias !== null && dias < 0) return <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">Venció el {diaCorto(expires_on!)}</span>;
  if (dias !== null && dias <= DIAS_AVISO_PAPEL) {
    return <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">{dias === 0 ? 'Vence hoy' : `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`}</span>;
  }
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COLOR_PAPEL[status]}`}>{NOMBRE_PAPEL[status]}</span>;
}

export function PapelesAuto({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { puedeCarro } = useSesion();
  const [editando, setEditando] = useState<TipoPapel | null>(null);
  if (!exp) return null;
  const edita = puedeCarro('carros.editar', c.condition);
  const lista = papelesDe(c.condition);
  const de = (k: string) => exp.papeles.find((p) => p.kind === k);
  if (!edita && !exp.papeles.length) return null;
  const mal = lista.filter((p) => ['falta', 'tramite'].includes(de(p.clave)?.status ?? '')).length;
  return (
    <Seccion icono={<FileText className="size-4" />} titulo="Papeles" extra={mal > 0 && <span className="text-xs font-semibold text-red-700">{mal === 1 ? 'Falta 1' : `Faltan ${mal}`}</span>}>
      <ul className="divide-y divide-slate-100">
        {lista.map((p) => {
          const x = de(p.clave);
          const cuerpo = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium text-slate-900">{p.nombre}</span>
                {(x?.note || (x?.expires_on && x.status === 'si')) && (
                  <span className="block truncate text-xs text-slate-500">{[x.expires_on ? `Vence el ${diaCorto(x.expires_on)}` : null, x.note].filter(Boolean).join(' · ')}</span>
                )}
              </span>
              <InsigniaPapel status={x?.status} expires_on={x?.expires_on} />
              {edita && <ChevronRight className="size-4 shrink-0 text-slate-300" />}
            </>
          );
          return (
            <li key={p.clave}>
              {edita ? (
                <button className="flex w-full items-center gap-2 py-2.5 text-left hover:bg-slate-50" onClick={() => setEditando(p)}>
                  {cuerpo}
                </button>
              ) : (
                <div className="flex items-center gap-2 py-2.5">{cuerpo}</div>
              )}
            </li>
          );
        })}
      </ul>
      <ModalPapel
        carroId={c.id}
        papel={editando}
        actual={editando ? de(editando.clave) : undefined}
        cerrar={() => setEditando(null)}
        hecho={() => {
          setEditando(null);
          alCambiar();
        }}
      />
    </Seccion>
  );
}

export function ModalPapel({ carroId, papel, actual, cerrar, hecho }: { carroId: string; papel: TipoPapel | null; actual?: Pick<Papel, 'status' | 'expires_on' | 'note'>; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, setError, enviar } = useEnviar();
  const [f, setF] = useState({ status: 'si' as EstadoPapel, vence: '', nota: '' });
  useEffect(() => {
    if (!papel) return;
    setError(null);
    setF({ status: actual?.status ?? 'si', vence: actual?.expires_on ?? '', nota: actual?.note ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [papel?.clave, carroId]);
  return (
    <Modal titulo={papel?.nombre ?? ''} abierto={!!papel} cerrar={cerrar}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api(`/carros/${carroId}/papeles/${papel!.clave}`, { method: 'PUT', body: { status: f.status, expires_on: f.vence || null, note: f.nota } }))) hecho();
        }}
      >
        <Opciones valor={f.status} columnas="grid-cols-2" opciones={ESTADOS_PAPEL} elegir={(status) => setF({ ...f, status })} />
        {papel?.vence && f.status === 'si' && (
          <Campo etiqueta="¿Cuándo vence?" ayuda={`La app avisa ${DIAS_AVISO_PAPEL} días antes.`}>
            <input className="entrada" type="date" value={f.vence} onChange={(e) => setF({ ...f, vence: e.target.value })} />
          </Campo>
        )}
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. La trae el gestor, llega el viernes" maxLength={200} />
        </Campo>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Taller

/** «Prometido para el 12 dic», en rojo si ya pasó. */
export function Promesa({ orden: o }: { orden: OrdenTaller }) {
  if (o.status !== 'abierta') {
    return <span className="text-xs text-slate-500">{o.status === 'cancelada' ? 'Cancelada' : 'Terminada'} {o.closed_at ? hace(o.closed_at) : ''}</span>;
  }
  if (!o.promised_on) return <span className="text-xs text-slate-500">Sin fecha prometida</span>;
  const d = diasEntre(diaMx(), o.promised_on);
  if (d < 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
        <CircleAlert className="size-3.5" /> {d === -1 ? '1 día tarde' : `${-d} días tarde`}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
      <Clock className="size-3.5" /> {d === 0 ? 'Lo prometió para hoy' : d === 1 ? 'Lo prometió para mañana' : `Prometido para el ${diaCorto(o.promised_on)}`}
    </span>
  );
}

export function OrdenesAuto({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { puede, puedeCarro } = useSesion();
  const [nueva, setNueva] = useState(false);
  const [editar, setEditar] = useState<OrdenTaller | null>(null);
  const [cerrar, setCerrar] = useState<{ o: OrdenTaller; cancelada: boolean } | null>(null);
  if (!exp) return null;
  const edita = puedeCarro('carros.editar', c.condition) && !c.delivered_at;
  if (!edita && !exp.ordenes.length) return null;
  const fin = () => {
    setNueva(false);
    setEditar(null);
    setCerrar(null);
    alCambiar();
  };
  return (
    <Seccion icono={<Wrench className="size-4" />} titulo="Taller" extra={edita && <Mas onClick={() => setNueva(true)}>Nueva orden</Mas>}>
      {exp.ordenes.length === 0 ? (
        <p className="text-sm text-slate-500">No ha ido al taller.</p>
      ) : (
        <ul className="space-y-2">
          {exp.ordenes.map((o) => (
            <li key={o.id} className={`rounded-xl p-3 ring-1 ${o.status === 'abierta' ? 'bg-orange-50/60 ring-orange-200' : 'bg-white ring-slate-200'}`}>
              <div className="flex items-start justify-between gap-2">
                <b className="text-sm text-slate-900">{o.shop}</b>
                <Promesa orden={o} />
              </div>
              <p className="mt-0.5 text-sm text-slate-700">{o.work}</p>
              {o.close_notes && <p className="text-xs text-slate-500">{o.close_notes}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {(o.final_cost ?? o.estimate) !== null && (
                  <span className="mr-auto text-sm font-semibold text-slate-800">
                    {precio(o.final_cost ?? o.estimate)} <span className="text-xs font-normal text-slate-500">{o.final_cost !== null ? 'costó' : 'presupuesto'}</span>
                  </span>
                )}
                {o.status === 'abierta' && (edita || puede('carros.mover')) && (
                  <>
                    {edita && (
                      <button className="btn-secundario ml-auto px-3 py-1.5 text-xs" onClick={() => setEditar(o)}>
                        <Pencil className="size-3.5" /> Cambiar
                      </button>
                    )}
                    <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setCerrar({ o, cancelada: false })}>
                      <Check className="size-3.5" /> Ya quedó
                    </button>
                    {edita && (
                      <button className="px-1 text-xs font-semibold text-slate-500 hover:text-red-700" onClick={() => setCerrar({ o, cancelada: true })}>
                        Cancelar
                      </button>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ModalOrden abierto={nueva || !!editar} orden={editar} carro={{ id: c.id, titulo: tituloCarro(c), disponible: c.status === 'disponible' }} cerrar={() => (setNueva(false), setEditar(null))} hecho={fin} />
      <ModalCerrarOrden orden={cerrar?.o ?? null} cancelada={cerrar?.cancelada} cerrar={() => setCerrar(null)} hecho={fin} />
    </Seccion>
  );
}

// ---------------------------------------------------------------------------
// Costos y ganancia

export function CostosAuto({ carro: c, exp, alCambiar }: PropsSeccion) {
  const { enviando, error, setError, enviar } = useEnviar();
  const { preguntar, dialogo } = useConfirmar();
  const [modal, setModal] = useState<'costo' | 'gasto' | null>(null);
  const [f, setF] = useState({ costo: '', kind: 'limpieza', amount: '', description: '', spent_on: '' });
  if (!exp?.costos) return null;
  const { cost, gastos } = exp.costos;
  const total = gastos.reduce((s, g) => s + g.amount, 0);
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price && (!c.promo_until || c.promo_until >= diaMx()) ? c.sale_price : c.price;
  const vendido = c.status === 'vendido';
  const venta = vendido ? c.sold_price : oferta;
  const ganancia = cost !== null && venta !== null ? venta - cost - total : null;
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const ok = await enviar(() =>
      modal === 'costo'
        ? api(`/carros/${c.id}/costo`, { method: 'PUT', body: { cost: f.costo } })
        : api(`/carros/${c.id}/gastos`, { body: { kind: f.kind, amount: f.amount, description: f.description, spent_on: f.spent_on || null } }),
    );
    if (ok) {
      setModal(null);
      alCambiar();
    }
  }
  const fila = (n: string, v: ReactNode, fuerte = false) => (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${fuerte ? 'border-t border-slate-200 pt-2.5 text-base font-bold text-slate-900' : 'text-sm text-slate-700'}`}>
      <span>{n}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  );
  return (
    <Seccion
      icono={<Wallet className="size-4" />}
      titulo="Costos y ganancia"
      extra={
        <Mas
          onClick={() => {
            setError(null);
            setF({ costo: '', kind: 'limpieza', amount: '', description: '', spent_on: diaMx() });
            setModal('gasto');
          }}
        >
          Anotar gasto
        </Mas>
      }
    >
      {dialogo}
      <p className="-mt-2 mb-2 text-xs text-slate-500">Esto solo lo ven los gerentes y Dirección.</p>
      {fila(vendido ? 'Se vendió en' : 'Precio de venta', precio(venta) ?? 'Sin precio')}
      {fila(
        'Costó comprarlo',
        <button
          className="inline-flex items-center gap-1.5 font-semibold text-marca-700 hover:underline"
          onClick={() => {
            setError(null);
            setF({ ...f, costo: cost?.toString() ?? '' });
            setModal('costo');
          }}
        >
          {cost !== null ? `− ${precio(cost)}` : 'Anotar'} <Pencil className="size-3.5" />
        </button>,
      )}
      {fila('Gastos', total ? `− ${precio(total)}` : precio(0))}
      {gastos.length > 0 && (
        <ul className="mb-2 space-y-1 border-l-2 border-slate-100 pl-3 text-xs text-slate-600">
          {gastos.map((g) => (
            <li key={g.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">
                {nombreGasto(g.kind)}
                {g.description ? `: ${g.description}` : ''} <span className="text-slate-400">· {diaCorto(g.spent_on)}</span>
              </span>
              <span className="tabular-nums">{precio(g.amount)}</span>
              <button
                aria-label={`Quitar gasto de ${precio(g.amount)}`}
                className="text-slate-400 hover:text-red-700"
                onClick={async () => {
                  if (!(await preguntar('Quitar el gasto', `Se borra ${nombreGasto(g.kind).toLowerCase()} por ${precio(g.amount)}.`, 'Quitar', true))) return;
                  if (await enviar(() => api(`/carros/${c.id}/gastos/${g.id}`, { method: 'DELETE' }))) alCambiar();
                }}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {fila(
        vendido ? 'Se ganó' : 'Se ganaría',
        ganancia === null ? (
          <span className="text-sm font-normal text-slate-400">{cost === null ? 'Falta el costo' : 'Falta el precio'}</span>
        ) : (
          <span className={ganancia < 0 ? 'text-red-700' : 'text-exito-700'}>
            {precio(ganancia)}
            {venta ? <span className="ml-1.5 text-xs font-semibold text-slate-500">{Math.round((ganancia / venta) * 100)}%</span> : null}
          </span>
        ),
        true,
      )}
      {error && !modal && <MensajeError texto={error} />}
      <Modal titulo={modal === 'costo' ? '¿Cuánto costó comprarlo?' : 'Anotar un gasto'} abierto={!!modal} cerrar={() => setModal(null)}>
        <form onSubmit={guardar} className="space-y-3">
          {modal === 'costo' ? (
            <Campo etiqueta="Costo de compra">
              <input className="entrada" autoFocus inputMode="numeric" value={f.costo} onChange={(e) => setF({ ...f, costo: e.target.value })} placeholder="$" />
            </Campo>
          ) : (
            <>
              <Opciones valor={f.kind} columnas="grid-cols-2" opciones={GASTOS.map((g) => ({ valor: g.clave, nombre: g.nombre }))} elegir={(kind) => setF({ ...f, kind })} />
              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="¿Cuánto? *">
                  <input className="entrada" required inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="$" />
                </Campo>
                <Campo etiqueta="¿Cuándo?">
                  <input className="entrada" type="date" max={diaMx()} value={f.spent_on} onChange={(e) => setF({ ...f, spent_on: e.target.value })} />
                </Campo>
              </div>
              <Campo etiqueta="¿En qué? (opcional)">
                <input className="entrada" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ej. 4 llantas nuevas" maxLength={200} />
              </Campo>
            </>
          )}
          <PieFormulario error={error} enviando={enviando} cancelar={() => setModal(null)} boton="Guardar" />
        </form>
      </Modal>
    </Seccion>
  );
}

/** Resumen de guardado correcto (para pantallas que no cambian solas). */
export const Listo = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2 rounded-xl bg-exito-50 p-3 text-sm font-medium text-exito-800 ring-1 ring-exito-200">
    <CircleCheck className="size-5 shrink-0" /> {children}
  </p>
);
