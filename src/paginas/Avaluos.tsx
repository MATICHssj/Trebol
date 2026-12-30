import { Camera, Check, CircleAlert, ClipboardCheck, LoaderCircle, Plus, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { PUNTOS_AVALUO, VALORES_PUNTO, type PuntosAvaluo, type ValorPunto } from '../../shared/operacion';
import type { Avaluo, AvaluoDetalle, EstadoAvaluo } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { Contacto, Pestanas, PieFormulario, useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { useAgencias } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, numero, precio, reducirImagen, tituloCarro, useDatos } from '../util';

const ESTADO: Record<EstadoAvaluo, { nombre: string; color: string }> = {
  revision: { nombre: 'Falta valuarlo', color: 'bg-amber-100 text-amber-900' },
  ofrecido: { nombre: 'Esperando al cliente', color: 'bg-sky-100 text-sky-800' },
  aceptado: { nombre: 'Aceptó', color: 'bg-exito-100 text-exito-800' },
  rechazado: { nombre: 'No aceptó', color: 'bg-slate-200 text-slate-700' },
};
const Insignia = ({ e }: { e: EstadoAvaluo }) => <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADO[e].color}`}>{ESTADO[e].nombre}</span>;

const VACIO = { client_name: '', client_phone: '', brand: '', model: '', version: '', year: '', color: '', mileage: '', transmission: '', plates: '', vin: '', agency_id: '' };

/** Datos del cliente y de su auto (alta y corrección). */
function FormularioAvaluo({ inicial, boton, guardar, cancelar, conAgencia }: { inicial: typeof VACIO; boton: string; guardar: (f: typeof VACIO) => Promise<void>; cancelar: () => void; conAgencia?: boolean }) {
  const [f, setF] = useState(inicial);
  const { enviando, error, enviar } = useEnviar();
  const agencias = useAgencias().filter((a) => a.kind === 'agencia' || a.kind === 'bodega');
  const c = (k: keyof typeof VACIO, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Campo etiqueta={etiqueta}>
      <input className="entrada" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </Campo>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(() => guardar(f));
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        {c('client_name', 'Cliente *', { required: true, maxLength: 120 })}
        {c('client_phone', 'Su teléfono', { type: 'tel', inputMode: 'tel', maxLength: 30 })}
        {c('brand', 'Marca *', { required: true, maxLength: 60, placeholder: 'Ej. Nissan' })}
        {c('model', 'Modelo *', { required: true, maxLength: 80, placeholder: 'Ej. Versa' })}
        {c('year', 'Año', { inputMode: 'numeric', maxLength: 4 })}
        {c('version', 'Versión', { maxLength: 80 })}
        {c('mileage', 'Kilometraje', { inputMode: 'numeric' })}
        {c('color', 'Color', { maxLength: 40 })}
        {c('plates', 'Placas', { maxLength: 20, autoCapitalize: 'characters' })}
        {c('transmission', 'Transmisión', { maxLength: 30, placeholder: 'Automática o manual' })}
      </div>
      {c('vin', 'Número de serie (VIN)', { maxLength: 40, autoCapitalize: 'characters' })}
      {conAgencia && (
        <Campo etiqueta="¿En qué agencia está?">
          <select className="entrada" value={f.agency_id} onChange={(e) => setF({ ...f, agency_id: e.target.value })}>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
      )}
      <PieFormulario error={error} enviando={enviando} cancelar={cancelar} boton={boton} />
    </form>
  );
}

export function Avaluos() {
  const { yo } = useSesion();
  const navegar = useNavigate();
  const [ver, setVer] = useState<'abiertos' | 'cerrados'>('abiertos');
  const [nuevo, setNuevo] = useState(false);
  const [p, setP] = useSearchParams();
  const pideNuevo = p.has('nuevo');
  useEffect(() => {
    if (pideNuevo) (setNuevo(true), setP({}, { replace: true }));
  }, [pideNuevo, setP]);
  const { datos, error, cargando, recargar } = useDatos(() => api<Avaluo[]>(`/avaluos?estado=${ver}`), [ver], 30_000);
  return (
    <div>
      <Encabezado
        titulo="Avalúos"
        subtitulo="Autos que un cliente quiere dejar a cuenta. El asesor lo pide, el valuador lo revisa y ofrece; si el cliente acepta, pasa al inventario."
        acciones={
          <button className="btn-primario" onClick={() => setNuevo(true)}>
            <Plus className="size-4" /> Pedir avalúo
          </button>
        }
      />
      <Pestanas
        valor={ver}
        elegir={setVer}
        opciones={[
          { valor: 'abiertos', nombre: 'En proceso' },
          { valor: 'cerrados', nombre: 'Cerrados' },
        ]}
      />
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <Vacio icono={<ClipboardCheck className="size-7" />} titulo={ver === 'abiertos' ? 'No hay autos por valuar' : 'Todavía no hay avalúos cerrados'} />
      ) : (
        <ul className="grid gap-2 md:grid-cols-2">
          {datos.map((v) => (
            <li key={v.id}>
              <Link to={`/avaluos/${v.id}`} className="tarjeta flex gap-3 p-3 hover:shadow-md">
                <FotoCarro fotoId={v.portada} color={v.color} className="h-16 w-24 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <b className="min-w-0 truncate text-slate-900">{tituloCarro(v)}</b>
                    <Insignia e={v.status} />
                  </span>
                  <span className="block truncate text-sm text-slate-600">De {v.client_name}</span>
                  <span className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate">
                      {v.agency_name} · {hace(v.updated_at)}
                    </span>
                    {v.offer !== null && <b className="shrink-0 text-sm text-slate-900">{precio(v.offer)}</b>}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Modal titulo="Pedir un avalúo" abierto={nuevo} cerrar={() => setNuevo(false)}>
        <FormularioAvaluo
          inicial={{ ...VACIO, agency_id: yo?.agency_id ?? '' }}
          conAgencia
          boton="Pedir avalúo"
          cancelar={() => setNuevo(false)}
          guardar={async (f) => {
            const { id } = await api<{ id: string }>('/avaluos', { body: f });
            navegar(`/avaluos/${id}`);
          }}
        />
      </Modal>
    </div>
  );
}

const COLOR_VALOR: Record<ValorPunto, string> = {
  bien: 'bg-exito-600 text-white ring-exito-600',
  regular: 'bg-amber-500 text-white ring-amber-500',
  mal: 'bg-red-600 text-white ring-red-600',
};

export function AvaluoPagina() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { puedeCarro } = useSesion();
  const { datos: v, error, recargar } = useDatos(() => api<AvaluoDetalle>(`/avaluos/${id}`), [id], 30_000);
  const [puntos, setPuntos] = useState<PuntosAvaluo | null>(null);
  const [f, setF] = useState({ notes: '', repairs: '', offer: '' });
  const [editar, setEditar] = useState(false);
  const [respuesta, setRespuesta] = useState<boolean | null>(null);
  const [notas, setNotas] = useState('');
  const [placas, setPlacas] = useState('');
  const [foto, setFoto] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const guardando = useEnviar();
  const cerrando = useEnviar();
  useEffect(() => {
    // Se llena una vez con lo guardado; después manda lo que la persona va marcando
    if (v && puntos === null) {
      setPuntos(v.points);
      setF({ notes: v.notes ?? '', repairs: v.repairs?.toString() ?? '', offer: v.offer?.toString() ?? '' });
    }
  }, [v, puntos]);

  if (error && !v) return <><Encabezado titulo="Avalúo" atras /><MensajeError texto={error} /></>;
  if (!v || !puntos) return <Cargando />;
  const abierto = v.status === 'revision' || v.status === 'ofrecido';
  const valua = puedeCarro('carros.agregar', 'seminuevo') && abierto;
  const faltan = PUNTOS_AVALUO.filter((p) => !puntos[p.clave]).length;
  const mal = PUNTOS_AVALUO.filter((p) => puntos[p.clave]?.v === 'mal');

  // Cada punto se guarda al tocarlo: en el patio es fácil que se bloquee el teléfono a la mitad
  async function guardar(points: PuntosAvaluo, extra: Partial<typeof f> = {}) {
    setPuntos(points);
    await guardando.enviar(() => api(`/avaluos/${v!.id}`, { method: 'PUT', body: { points, notes: extra.notes ?? f.notes, repairs: extra.repairs ?? f.repairs } }));
  }
  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setSubiendo(archivos.length);
    await guardando.enviar(async () => {
      for (const a of Array.from(archivos)) {
        await api(`/avaluos/${v!.id}/fotos`, { method: 'POST', raw: await reducirImagen(a), tipo: 'image/jpeg' });
        setSubiendo((n) => n - 1);
      }
    });
    setSubiendo(0);
    if (entrada.current) entrada.current.value = '';
    recargar(true);
  }

  return (
    <div className="pb-6">
      <Encabezado titulo={tituloCarro(v)} subtitulo={[v.version, v.color, v.mileage !== null ? `${numero(v.mileage)} km` : null, v.transmission, v.plates].filter(Boolean).join(' · ')} atras acciones={<Insignia e={v.status} />} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <section className="tarjeta p-4">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {v.fotos.map((x) => (
                <span key={x.id} className="relative shrink-0">
                  <button onClick={() => setFoto(x.id)} aria-label="Ver foto">
                    <img src={urlFoto(x.id)} alt="" className="h-24 w-32 rounded-xl object-cover" />
                  </button>
                  {abierto && (
                    <button
                      className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-black/60 text-white"
                      aria-label="Quitar foto"
                      onClick={async () => {
                        await guardando.enviar(() => api(`/avaluos/${v.id}/fotos/${x.id}`, { method: 'DELETE' }));
                        recargar(true);
                      }}
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </span>
              ))}
              {abierto && (
                <button className="grid h-24 w-32 shrink-0 place-items-center rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 hover:bg-slate-50" onClick={() => entrada.current?.click()} disabled={subiendo > 0}>
                  <span className="flex flex-col items-center gap-1">
                    {subiendo ? <LoaderCircle className="size-5 animate-spin" /> : <Camera className="size-5" />}
                    {subiendo ? `Subiendo ${subiendo}` : 'Agregar fotos'}
                  </span>
                </button>
              )}
              {!abierto && !v.fotos.length && <p className="text-sm text-slate-500">Sin fotos.</p>}
              <input ref={entrada} type="file" accept="image/*" multiple hidden onChange={(e) => subir(e.target.files)} />
            </div>
          </section>

          <section className="tarjeta p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">Revisión punto por punto</h2>
              <span className={`text-xs font-semibold ${faltan ? 'text-amber-800' : 'text-exito-700'}`}>{faltan ? `Faltan ${faltan}` : 'Completa'}</span>
            </div>
            <ul className="space-y-3">
              {PUNTOS_AVALUO.map((p) => {
                const x = puntos[p.clave];
                return (
                  <li key={p.clave} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-40 flex-1">
                        <b className="block text-[15px] text-slate-900">{p.nombre}</b>
                        <span className="block text-xs text-slate-500">{p.detalle}</span>
                      </span>
                      {valua ? (
                        <span className="flex gap-1" role="group" aria-label={p.nombre}>
                          {VALORES_PUNTO.map((o) => (
                            <button
                              key={o.valor}
                              type="button"
                              aria-pressed={x?.v === o.valor}
                              onClick={() => guardar({ ...puntos, [p.clave]: { ...x, v: o.valor } })}
                              className={`h-9 rounded-lg px-3 text-sm font-semibold ring-1 ring-inset ${x?.v === o.valor ? COLOR_VALOR[o.valor] : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'}`}
                            >
                              {o.nombre}
                            </button>
                          ))}
                        </span>
                      ) : (
                        <span className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${x ? COLOR_VALOR[x.v] : 'bg-slate-100 text-slate-500'}`}>{x ? VALORES_PUNTO.find((o) => o.valor === x.v)?.nombre : 'Sin revisar'}</span>
                      )}
                    </div>
                    {valua && x && x.v !== 'bien' ? (
                      <input
                        className="entrada mt-2 py-2 text-sm"
                        placeholder="¿Qué tiene?"
                        defaultValue={x.n ?? ''}
                        maxLength={200}
                        onBlur={(e) => e.target.value !== (x.n ?? '') && guardar({ ...puntos, [p.clave]: { v: x.v, n: e.target.value } })}
                      />
                    ) : (
                      x?.n && <p className="mt-1 text-sm text-slate-600">{x.n}</p>
                    )}
                  </li>
                );
              })}
            </ul>
            {guardando.error && (
              <div className="mt-3">
                <MensajeError texto={guardando.error} />
              </div>
            )}
          </section>
        </div>

        <div className="space-y-4">
          <section className="tarjeta p-4">
            <h2 className="mb-1 font-semibold text-slate-900">{v.client_name}</h2>
            <p className="text-sm text-slate-600">
              Lo pidió {v.created_by_name} {hace(v.created_at)}, en {v.agency_name}.
            </p>
            {v.vin && <p className="mt-1 font-mono text-xs break-all text-slate-500">VIN {v.vin}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Contacto tel={v.client_phone} />
              {abierto && (
                <button className="btn-secundario px-2.5 py-1.5 text-xs" onClick={() => setEditar(true)}>
                  Corregir datos
                </button>
              )}
            </div>
          </section>

          <section className="tarjeta p-4">
            <h2 className="mb-2 font-semibold text-slate-900">Oferta</h2>
            {v.offer !== null && (
              <div className="mb-3">
                <div className="text-3xl font-extrabold text-slate-900">{precio(v.offer)}</div>
                <p className="text-xs text-slate-500">
                  La puso {v.offered_by_name} el {fecha(v.offered_at!)}
                </p>
              </div>
            )}
            {mal.length > 0 && (
              <p className="mb-2 flex items-start gap-2 text-sm text-red-800">
                <CircleAlert className="mt-0.5 size-4 shrink-0" /> Está mal: {mal.map((p) => p.nombre.toLowerCase()).join(', ')}.
              </p>
            )}
            {valua ? (
              <form
                className="space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await cerrando.enviar(async () => {
                    await api(`/avaluos/${v.id}`, { method: 'PUT', body: { points: puntos, notes: f.notes, repairs: f.repairs } });
                    await api(`/avaluos/${v.id}/oferta`, { body: { offer: f.offer } });
                  });
                  if (ok) recargar(true);
                }}
              >
                <Campo etiqueta="Arreglarlo costaría" ayuda="Para calcular tu oferta. No lo ve el cliente.">
                  <input className="entrada" inputMode="numeric" value={f.repairs} onChange={(e) => setF({ ...f, repairs: e.target.value })} placeholder="$" />
                </Campo>
                <Campo etiqueta="Notas">
                  <textarea className="entrada" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={1000} />
                </Campo>
                <Campo etiqueta={v.offer === null ? '¿Cuánto se ofrece?' : 'Cambiar la oferta'}>
                  <input className="entrada text-lg font-bold" inputMode="numeric" value={f.offer} onChange={(e) => setF({ ...f, offer: e.target.value })} placeholder="$" />
                </Campo>
                {cerrando.error && respuesta === null && <MensajeError texto={cerrando.error} />}
                <button className={`${v.status === 'ofrecido' ? 'btn-secundario' : 'btn-primario'} w-full`} disabled={cerrando.enviando || !f.offer || faltan > 0}>
                  {faltan ? `Faltan ${faltan} puntos por revisar` : v.status === 'ofrecido' ? 'Cambiar oferta' : 'Poner oferta'}
                </button>
              </form>
            ) : v.status === 'revision' ? (
              <p className="text-sm text-slate-600">El valuador está revisando el auto. Te avisamos cuando haya oferta.</p>
            ) : (
              v.notes && <p className="text-sm whitespace-pre-line text-slate-600">{v.notes}</p>
            )}
            {v.status === 'ofrecido' && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="mb-2 text-sm font-semibold text-slate-800">¿Qué dijo el cliente?</p>
                <div className="flex gap-2">
                  <button className="btn-secundario flex-1" onClick={() => setRespuesta(false)}>
                    <ThumbsDown className="size-4" /> No quiso
                  </button>
                  <button className="btn flex-1 bg-exito-600 text-white hover:bg-exito-700" onClick={() => setRespuesta(true)}>
                    <ThumbsUp className="size-4" /> Aceptó
                  </button>
                </div>
              </div>
            )}
            {!abierto && (
              <p className="mt-2 text-sm text-slate-600">
                {v.status === 'aceptado' ? 'El cliente aceptó' : 'El cliente no aceptó'} el {fecha(v.closed_at!)}. {v.close_notes}
              </p>
            )}
            {v.car_id && (
              <Link to={`/carros/${v.car_id}`} className="btn-primario mt-3 w-full">
                <Check className="size-4" /> Ver el auto en el inventario
              </Link>
            )}
          </section>
        </div>
      </div>

      <Modal titulo="Corregir datos" abierto={editar} cerrar={() => setEditar(false)}>
        <FormularioAvaluo
          inicial={{
            client_name: v.client_name, client_phone: v.client_phone ?? '', brand: v.brand, model: v.model, version: v.version ?? '', year: v.year?.toString() ?? '', color: v.color ?? '',
            mileage: v.mileage?.toString() ?? '', transmission: v.transmission ?? '', plates: v.plates ?? '', vin: v.vin ?? '', agency_id: v.agency_id,
          }}
          boton="Guardar"
          cancelar={() => setEditar(false)}
          guardar={async (x) => {
            await api(`/avaluos/${v.id}`, { method: 'PUT', body: x });
            setEditar(false);
            recargar(true);
          }}
        />
      </Modal>
      <Modal titulo={respuesta ? 'El cliente aceptó' : 'El cliente no quiso'} abierto={respuesta !== null} cerrar={() => setRespuesta(null)}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await cerrando.enviar(async () => {
              const r = await api<{ car_id?: string }>(`/avaluos/${v.id}/respuesta`, { body: { acepta: respuesta, notes: notas, offer: v.offer, plates: placas } });
              setRespuesta(null);
              if (r.car_id) navegar(`/carros/${r.car_id}`);
              else recargar(true);
            });
          }}
        >
          <p className="text-sm text-slate-600">
            {respuesta
              ? `El ${tituloCarro(v)} entra al inventario de ${v.agency_name} con sus fotos, a un costo de ${precio(v.offer)}. Después hay que ponerle precio y juntar sus papeles.`
              : 'El avalúo queda guardado por si el cliente regresa.'}
          </p>
          {respuesta && !v.plates && (
            <Campo etiqueta="Placas *" ayuda="Todo seminuevo entra con sus placas, para no repetirlo.">
              <input className="entrada uppercase" required minLength={4} maxLength={20} value={placas} onChange={(e) => setPlacas(e.target.value)} />
            </Campo>
          )}
          <Campo etiqueta="Nota (opcional)">
            <input className="entrada" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={300} placeholder={respuesta ? 'Ej. Se toma a cuenta de la camioneta' : 'Ej. Le ofrecieron más en otro lado'} />
          </Campo>
          <PieFormulario error={cerrando.error} enviando={cerrando.enviando} cancelar={() => setRespuesta(null)} boton={respuesta ? 'Pasar al inventario' : 'Cerrar avalúo'} />
        </form>
      </Modal>
      {foto && (
        <button className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setFoto(null)} aria-label="Cerrar foto">
          <img src={urlFoto(foto)} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </button>
      )}
    </div>
  );
}
