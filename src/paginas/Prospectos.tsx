import { CalendarClock, CalendarPlus, CarFront, Check, ChevronRight, Contact, Pencil, Plus, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { cerrada, ETAPAS_CLIENTE, nombreEtapaCliente, nombreOrigen, ORIGENES, RAZONES_PERDIDO, type EtapaCliente, type Prospecto } from '../../shared/clientes';
import { administraPersonal } from '../../shared/roles';
import { normalizar } from '../../shared/texto';
import { api } from '../api';
import { Contacto, diaCercano, diaMx, enlaceWhats, Opciones, Pestanas, PieFormulario, sumarDias, useEnviar } from '../apoyo';
import { Embudo } from '../componentes/Embudo';
import { ModalCita } from '../componentes/ModalCita';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useDirectorio } from '../datos';
import { GRUPO } from '../grupo';
import { DEMO } from '../modo';
import { useSesion } from '../sesion';
import { fecha, hace, precio, useDatos } from '../util';

const COLOR: Record<EtapaCliente, string> = {
  nuevo: 'bg-sky-100 text-sky-800',
  contactado: 'bg-marca-100 text-marca-800',
  cita: 'bg-violet-100 text-violet-800',
  negociando: 'bg-amber-100 text-amber-900',
  ganado: 'bg-exito-100 text-exito-800',
  perdido: 'bg-slate-200 text-slate-700',
};
const Etapa = ({ e }: { e: EtapaCliente }) => <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${COLOR[e]}`}>{nombreEtapaCliente(e)}</span>;

/** Lo que busca, en una línea. */
const busca = (l: Prospecto) =>
  [l.want ?? l.car_label, l.want_kind, l.year_min && `${l.year_min} o más nuevo`, l.budget && `hasta ${precio(l.budget)}`].filter(Boolean).join(' · ') || 'Todavía no dice qué busca';

interface Asesor {
  id: string;
  name: string;
  abiertos: number;
  atrasados: number;
  ganados: number;
  perdidos: number;
}

export function Prospectos() {
  const { yo } = useSesion();
  const navegar = useNavigate();
  const jefe = !!yo && administraPersonal(yo);
  const [p, setP] = useSearchParams();
  const [ver, setVer] = useState<'abiertos' | 'tablero' | 'cerrados' | 'equipo'>('abiertos');
  const [q, setQ] = useState('');
  const [nuevo, setNuevo] = useState(false);
  // El botón «Nuevo» de la barra lleva a esta pantalla con ?nuevo
  const pideNuevo = p.has('nuevo');
  useEffect(() => {
    if (pideNuevo) (setNuevo(true), setP({}, { replace: true }));
  }, [pideNuevo, setP]);
  const asesor = p.get('asesor') ?? '';
  const { datos, error, cargando, recargar } = useDatos(
    () => api<{ lista: Prospecto[]; equipo: Asesor[] }>(`/prospectos?ver=${ver === 'cerrados' ? 'cerrados' : 'abiertos'}${asesor ? `&asesor=${asesor}` : ''}`),
    [ver, asesor],
    60_000,
  );
  const hoy = diaMx();
  const t = normalizar(q);
  const lista = (datos?.lista ?? []).filter((l) => !t || normalizar(`${l.client_name} ${l.client_phone ?? ''} ${l.want ?? ''} ${l.car_label ?? ''} ${l.seller_name}`).includes(t));
  const grupos =
    ver === 'cerrados'
      ? [{ n: '', l: lista }]
      : [
          { n: 'Atrasados', l: lista.filter((l) => l.next_on && l.next_on < hoy) },
          { n: 'Para hoy', l: lista.filter((l) => l.next_on === hoy) },
          { n: 'Después', l: lista.filter((l) => !l.next_on || l.next_on > hoy) },
        ].filter((g) => g.l.length);
  const elegido = datos?.equipo.find((x) => x.id === asesor)?.name;

  return (
    <div>
      <Encabezado
        titulo="Clientes"
        subtitulo="Quién preguntó, qué busca y cuándo hay que llamarle. Las citas y cotizaciones con teléfono entran solas."
        acciones={
          <button className="btn-primario" onClick={() => setNuevo(true)}>
            <Plus className="size-4" /> Cliente
          </button>
        }
      />
      <Pestanas
        valor={ver}
        elegir={setVer}
        opciones={[
          { valor: 'abiertos', nombre: 'Por llamar' },
          { valor: 'tablero', nombre: 'Tablero' },
          { valor: 'cerrados', nombre: 'Cerrados' },
          ...(jefe ? [{ valor: 'equipo' as const, nombre: 'Por asesor' }] : []),
        ]}
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : ver === 'equipo' ? (
        datos?.equipo.length ? (
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {datos.equipo.map((a) => (
              <li key={a.id}>
                <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50" onClick={() => (setVer('abiertos'), setP({ asesor: a.id }, { replace: true }))}>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-slate-900">{a.name}</b>
                    <span className="block text-sm text-slate-600">
                      {a.abiertos} en proceso · en 30 días: {a.ganados} {a.ganados === 1 ? 'compró' : 'compraron'}, {a.perdidos} no
                    </span>
                  </span>
                  {a.atrasados > 0 && <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">{a.atrasados} sin llamar</span>}
                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio icono={<Contact className="size-7" />} titulo="Tu equipo todavía no tiene clientes en seguimiento" />
        )
      ) : (
        <>
          {asesor && (
            <p className="mb-3 text-sm text-slate-600">
              Solo los de <b>{elegido ?? 'ese asesor'}</b>.{' '}
              <button className="font-semibold text-marca-700 underline" onClick={() => setP({}, { replace: true })}>
                Ver todos
              </button>
            </p>
          )}
          <label className="relative mb-4 block">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input className="entrada pl-9" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, teléfono o auto" aria-label="Buscar cliente" />
          </label>
          {ver === 'tablero' && lista.length > 0 && <Embudo clientes={lista} hecho={() => recargar(true)} />}
          {ver !== 'tablero' && grupos.map((g) => (
            <section key={g.n} className="mb-5">
              {g.n && (
                <h2 className={`mb-2 text-sm font-bold ${g.n === 'Atrasados' ? 'text-red-700' : 'text-slate-700'}`}>
                  {g.n} <span className="text-slate-400">{g.l.length}</span>
                </h2>
              )}
              <ul className="grid gap-2 md:grid-cols-2">
                {g.l.map((l) => (
                  <li key={l.id} className="min-w-0">
                    <Link to={`/prospectos/${l.id}`} className="tarjeta block p-3 hover:shadow-md">
                      <span className="flex items-start justify-between gap-2">
                        <b className="min-w-0 truncate text-slate-900">{l.client_name}</b>
                        <Etapa e={l.stage} />
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-slate-600">{busca(l)}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {l.next_on && !l.closed_at && (
                          <span className={l.next_on < hoy ? 'font-semibold text-red-700' : ''}>
                            <CalendarClock className="mr-1 inline size-3.5" />
                            {diaCercano(l.next_on)}
                          </span>
                        )}
                        {l.lost_reason && <span>{l.lost_reason}</span>}
                        {l.seller_id !== yo?.id && <span>{l.seller_name}</span>}
                        {l.coincidencias > 0 && (
                          <span className="rounded-full bg-exito-100 px-2 py-0.5 font-semibold text-exito-800">
                            Hay {l.coincidencias} como el que busca
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!lista.length && <Vacio icono={<Contact className="size-7" />} titulo={q ? 'Nadie coincide con eso' : ver === 'cerrados' ? 'Todavía no se cierra ninguno' : 'No hay clientes en seguimiento'} texto={q || ver === 'cerrados' ? undefined : 'Agrega al siguiente que pregunte por un auto.'} />}
        </>
      )}
      {nuevo && <ModalCliente cerrar={() => setNuevo(false)} hecho={(id) => navegar(`/prospectos/${id}`)} />}
    </div>
  );
}

/** Alta o corrección de un cliente. */
export function ModalCliente({ cliente: l, carro, cerrar, hecho }: { cliente?: Prospecto; carro?: { id: string; label: string }; cerrar: () => void; hecho: (id: string) => void }) {
  const { yo } = useSesion();
  const jefe = !!yo && administraPersonal(yo);
  const asesores = useDirectorio().filter((x) => !['patio', 'caseta', 'valuador', 'preparador', 'taller'].includes(x.role));
  const { enviando, error, enviar } = useEnviar();
  const [f, setF] = useState({
    client_name: l?.client_name ?? '', client_phone: l?.client_phone ?? '', source: l?.source ?? 'piso', want: l?.want ?? '', want_kind: l?.want_kind ?? '', year_min: String(l?.year_min ?? ''),
    budget: String(l?.budget ?? ''), seller_id: l?.seller_id ?? yo?.id ?? '', next_on: sumarDias(diaMx(), 1), note: '', privacidad: false,
  });
  const c = (k: keyof typeof f) => ({ value: f[k] as string, onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });
  async function guardar(e: FormEvent) {
    e.preventDefault();
    let id = l?.id ?? '';
    const ok = await enviar(async () => {
      if (l) await api(`/prospectos/${l.id}`, { method: 'PUT', body: f });
      else id = (await api<{ id: string }>('/prospectos', { body: { ...f, car_id: carro?.id } })).id;
    });
    if (ok) hecho(id);
  }
  return (
    <Modal titulo={l ? 'Corregir datos' : 'Cliente nuevo'} abierto cerrar={cerrar}>
      <form className="space-y-3" onSubmit={guardar}>
        {carro && (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
            Preguntó por el <b className="text-slate-900">{carro.label}</b>
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Nombre *">
            <input className="entrada" required maxLength={120} {...c('client_name')} />
          </Campo>
          <Campo etiqueta="Teléfono">
            <input className="entrada" type="tel" inputMode="tel" maxLength={30} placeholder="10 dígitos" {...c('client_phone')} />
          </Campo>
        </div>
        <Campo etiqueta="¿Cómo llegó?">
          <select className="entrada" {...c('source')}>
            {ORIGENES.map((o) => (
              <option key={o.clave} value={o.clave}>
                {o.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="¿Qué busca?" ayuda="Marca y modelo. Si no lo hay, te avisamos cuando entre uno.">
          <input className="entrada" maxLength={80} placeholder="Ej. Honda Civic" {...c('want')} />
        </Campo>
        <div className="grid grid-cols-3 gap-2">
          <Campo etiqueta="Tipo">
            <select className="entrada" {...c('want_kind')}>
              <option value="">Los dos</option>
              <option value="nuevo">Nuevo</option>
              <option value="seminuevo">Seminuevo</option>
            </select>
          </Campo>
          <Campo etiqueta="Desde el año">
            <input className="entrada" inputMode="numeric" maxLength={4} {...c('year_min')} />
          </Campo>
          <Campo etiqueta="Hasta ($)">
            <input className="entrada" inputMode="numeric" {...c('budget')} />
          </Campo>
        </div>
        {jefe && (
          <Campo etiqueta="¿Quién lo atiende?">
            <select className="entrada" {...c('seller_id')}>
              {yo && <option value={yo.id}>Yo ({yo.name})</option>}
              {asesores
                .filter((x) => x.id !== yo?.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {x.agency_name ? ` · ${x.agency_name}` : ''}
                  </option>
                ))}
            </select>
          </Campo>
        )}
        {!l && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Buscarlo el">
                <input className="entrada" type="date" required min={diaMx()} {...c('next_on')} />
              </Campo>
              <Campo etiqueta="Nota (opcional)">
                <input className="entrada" maxLength={500} placeholder="Ej. Lo quiere para su hija" {...c('note')} />
              </Campo>
            </div>
            <label className="flex items-center gap-3 text-sm text-slate-700">
              <input type="checkbox" className="size-5 shrink-0 accent-marca-700" checked={f.privacidad} onChange={(e) => setF({ ...f, privacidad: e.target.checked })} />
              Ya le di el aviso de privacidad
            </label>
          </>
        )}
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}

interface Detalle extends Prospecto {
  notas: { id: string; message: string; created_at: string; user_name: string | null }[];
  autos: { id: string; label: string; version: string | null; color: string | null; price: number | null; sale_price: number | null; promo_until: string | null; cover_photo_id: string | null; published: number; agency_name: string | null }[];
}

export function ProspectoPagina() {
  const { id = '' } = useParams();
  const { yo, usa } = useSesion();
  const { datos: l, error, cargando, recargar } = useDatos(() => api<Detalle>(`/prospectos/${id}`), [id], 60_000);
  const [modal, setModal] = useState<'avance' | 'datos' | 'cita' | null>(null);
  const { enviando, error: errorP, enviar } = useEnviar();
  if (cargando && !l) return <Cargando />;
  if (!l) return (
    <>
      <Encabezado titulo="Cliente" atras />
      <MensajeError texto={error ?? 'No se encontró'} reintentar={() => recargar()} />
    </>
  );
  const nombre = l.client_name.split(' ')[0];
  const atrasado = !l.closed_at && !!l.next_on && l.next_on < diaMx();
  const hecho = () => (setModal(null), recargar(true));
  const enlacePrivacidad = `${location.origin}${import.meta.env.BASE_URL}privacidad`;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Encabezado
        titulo={l.client_name}
        subtitulo={`${nombreOrigen(l.source)} · desde ${hace(l.created_at)}${l.seller_id !== yo?.id ? ` · lo atiende ${l.seller_name}` : ''}`}
        atras
        acciones={
          !l.closed_at && (
            <button className="btn-secundario px-3" onClick={() => setModal('datos')} aria-label="Corregir datos">
              <Pencil className="size-4" />
            </button>
          )
        }
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      <section className={`tarjeta p-4 ${atrasado ? 'border-red-200' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Busca</p>
            <p className="font-semibold text-slate-900">{busca(l)}</p>
            {l.car_id && (
              <Link to={`/carros/${l.car_id}`} className="text-sm font-medium text-marca-700 underline">
                Preguntó por el {l.car_label}
              </Link>
            )}
          </div>
          <Etapa e={l.stage} />
        </div>
        {l.closed_at ? (
          <p className="mt-3 text-sm text-slate-600">
            Se cerró {hace(l.closed_at)}
            {l.lost_reason ? `: ${l.lost_reason.toLowerCase()}` : ''}.
          </p>
        ) : (
          <p className={`mt-3 text-sm ${atrasado ? 'font-semibold text-red-700' : 'text-slate-700'}`}>
            {atrasado ? 'Había que buscarlo' : 'Toca buscarlo'}: {l.next_on ? diaCercano(l.next_on).toLowerCase() : 'sin fecha'}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Contacto tel={l.client_phone} mensaje={`Hola ${nombre}, te escribo de ${GRUPO.nombre}.`} />
          {usa('citas') && !l.closed_at && (
            <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => setModal('cita')}>
              <CalendarPlus className="size-3.5" /> Agendar cita
            </button>
          )}
        </div>
        <button className="btn-primario mt-3 w-full" onClick={() => setModal('avance')}>
          <Check className="size-4" /> {l.closed_at ? 'Volver a abrir' : 'Anotar qué pasó'}
        </button>
      </section>

      {!l.privacy_at && !l.closed_at && (
        <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
          <ShieldCheck className="size-5 shrink-0 text-amber-700" />
          <span className="min-w-0 flex-1">Falta darle el aviso de privacidad.</span>
          {l.client_phone && !DEMO && (
            <a className="btn-secundario px-2.5 py-1.5 text-xs" href={enlaceWhats(l.client_phone, `Hola ${nombre}, este es el aviso de privacidad de ${GRUPO.nombre}: ${enlacePrivacidad}`)} target="_blank" rel="noopener noreferrer">
              Mandarlo
            </a>
          )}
          <button className="btn-secundario px-2.5 py-1.5 text-xs" disabled={enviando} onClick={() => enviar(() => api(`/prospectos/${l.id}/privacidad`, { body: {} })).then((ok) => void (ok && recargar(true)))}>
            Ya se lo di
          </button>
          {errorP && <MensajeError texto={errorP} />}
        </section>
      )}

      {l.autos.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold text-slate-900">Autos que le pueden gustar</h2>
          <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
            {l.autos.map((a) => (
              <li key={a.id}>
                <Link to={`/carros/${a.id}`} className="flex items-center gap-3 p-3 hover:bg-slate-50">
                  <FotoCarro fotoId={a.cover_photo_id} color={a.color} className="h-12 w-16 shrink-0 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-slate-900">{a.label}</b>
                    <span className="block truncate text-sm text-slate-600">{[a.version, a.color, a.agency_name].filter(Boolean).join(' · ')}</span>
                  </span>
                  <b className="shrink-0 text-sm">{a.price ? precio(a.price) : 'Sin precio'}</b>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!l.autos.length && l.want && !l.closed_at && (
        <p className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-700">
          <CarFront className="size-4 shrink-0" /> No hay ninguno así ahora. Cuando entre o se libere uno, te llega un aviso.
        </p>
      )}

      <section>
        <h2 className="mb-2 font-bold text-slate-900">Lo que ha pasado</h2>
        <ol className="tarjeta divide-y divide-slate-100">
          {l.notas.map((n) => (
            <li key={n.id} className="px-4 py-3 text-sm">
              <p className="whitespace-pre-line text-slate-800">{n.message}</p>
              <p className="text-xs text-slate-500">
                {n.user_name ?? 'Alguien'} · {fecha(n.created_at)}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {modal === 'avance' && <ModalAvance l={l} cerrar={() => setModal(null)} hecho={hecho} />}
      {modal === 'datos' && <ModalCliente cliente={l} cerrar={() => setModal(null)} hecho={hecho} />}
      <ModalCita abierto={modal === 'cita'} modo="cita" cliente={{ nombre: l.client_name, tel: l.client_phone ?? '', asesor: l.seller_id }} cerrar={() => setModal(null)} hecho={hecho} />
    </div>
  );
}

/** Lo que pasó con un cliente. `etapa`: a cuál se quiere pasar (al arrastrarlo en el tablero). */
export function ModalAvance({ l, etapa, cerrar, hecho }: { l: Prospecto; etapa?: EtapaCliente; cerrar: () => void; hecho: () => void }) {
  const [stage, setStage] = useState<EtapaCliente>(etapa ? etapa : l.closed_at || l.stage === 'nuevo' ? 'contactado' : l.stage);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [dia, setDia] = useState(sumarDias(diaMx(), 2));
  const { enviando, error, setError, enviar } = useEnviar();
  useEffect(() => setError(null), [stage, setError]);
  const opciones = ETAPAS_CLIENTE.filter((e) => e.clave !== 'nuevo' && !(l.closed_at && cerrada(e.clave)));
  return (
    <Modal titulo={`¿Qué pasó con ${l.client_name}?`} abierto cerrar={cerrar}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api(`/prospectos/${l.id}/avance`, { body: { stage, note, reason, next_on: dia, desde: l.stage } }))) hecho();
        }}
      >
        <Campo etiqueta="Nota">
          <textarea className="entrada" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej. Contestó, lo va a platicar con su esposa" />
        </Campo>
        <Opciones valor={stage} elegir={setStage} opciones={opciones.map((e) => ({ valor: e.clave, nombre: e.nombre }))} />
        {stage === 'perdido' ? (
          <Campo etiqueta="¿Por qué? *">
            <select className="entrada" required value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Elegir…</option>
              {RAZONES_PERDIDO.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Campo>
        ) : (
          stage !== 'ganado' && (
            <Campo etiqueta="Volver a buscarlo el *">
              <input className="entrada" type="date" required min={diaMx()} value={dia} onChange={(e) => setDia(e.target.value)} />
            </Campo>
          )
        )}
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}
