import {
  ArrowRight,
  Camera,
  CarFront,
  Check,
  Clock,
  History,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Pencil,
  QrCode,
  Star,
  Trash2,
  Truck,
  Undo2,
} from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ESTADOS_CARRO, type CarroDetalle as TCarro, type EstadoCarro } from '../../shared/tipos';
import { api, urlFoto } from '../api';
import { Campo, Cargando, Encabezado, FotoCarro, InsigniaEstado, MensajeError, Modal } from '../componentes/ui';
import { useAgencias, useDirectorio } from '../datos';
import { useSesion } from '../sesion';
import { fecha, hace, horasDesde, numero, precio, reducirImagen, tituloCarro, useDatos } from '../util';

const ICONO_EVENTO: Record<string, ReactNode> = {
  creado: <CarFront className="size-3.5" />,
  salida: <Truck className="size-3.5" />,
  llegada: <Check className="size-3.5" />,
  cancelado: <Undo2 className="size-3.5" />,
  ubicacion: <MapPin className="size-3.5" />,
  editado: <Pencil className="size-3.5" />,
  estado: <Star className="size-3.5" />,
  eliminado: <Trash2 className="size-3.5" />,
};

const COLOR_EVENTO: Record<string, string> = {
  salida: 'bg-sky-100 text-sky-700',
  llegada: 'bg-marca-100 text-marca-700',
  cancelado: 'bg-amber-100 text-amber-700',
  creado: 'bg-violet-100 text-violet-700',
};

export function CarroDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { puede } = useSesion();
  const { datos: c, error, cargando, recargar } = useDatos(() => api<TCarro>(`/carros/${id}`), [id], 30_000);
  const [modal, setModal] = useState<'salida' | 'llegada' | 'cancelar' | 'eliminar' | null>(null);
  const [fotoGrande, setFotoGrande] = useState<string | null>(null);

  if (cargando && !c) return <Cargando />;
  if (error && !c)
    return (
      <>
        <Encabezado titulo="Carro" atras />
        <MensajeError texto={error} reintentar={() => recargar()} />
      </>
    );
  if (!c) return null;

  const cerrar = () => setModal(null);
  const hecho = () => {
    setModal(null);
    recargar(true);
  };

  const datosFicha: [string, ReactNode][] = [
    ['No. inventario', c.stock_number],
    ['Placas', c.plates],
    ['VIN', c.vin && <span className="font-mono text-[13px] break-all">{c.vin}</span>],
    ['Año', c.year],
    ['Versión', c.version],
    ['Color', c.color],
    ['Kilometraje', c.mileage !== null ? `${numero(c.mileage)} km` : null],
    ['Transmisión', c.transmission],
    ['Precio', precio(c.price)],
  ];

  return (
    <div className="pb-6">
      <Encabezado
        titulo={tituloCarro(c)}
        subtitulo={c.version}
        atras
        acciones={
          puede('carros.editar') && (
            <Link to={`/carros/${c.id}/editar`} className="btn-secundario px-3" aria-label="Editar">
              <Pencil className="size-4" />
              <span className="hidden sm:inline">Editar</span>
            </Link>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Galeria carro={c} alCambiar={() => recargar(true)} abrir={setFotoGrande} />
          <TarjetaUbicacion carro={c} abrir={setModal} />
          <section className="tarjeta p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Datos del carro</h2>
              <InsigniaEstado estado={c.status} grande />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {datosFicha.map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs font-medium text-slate-500">{k}</dt>
                  <dd className={`text-[15px] ${v ? 'font-medium text-slate-900' : 'text-slate-400'}`}>{v || '—'}</dd>
                </div>
              ))}
            </dl>
            {c.notes && (
              <div className="mt-4 rounded-xl bg-amber-50/70 p-3 text-sm whitespace-pre-line text-slate-800 ring-1 ring-amber-100">
                <div className="mb-1 text-xs font-semibold text-amber-800">Notas</div>
                {c.notes}
              </div>
            )}
          </section>
          {puede('carros.editar') && <CambioEstado carro={c} alCambiar={() => recargar(true)} />}
        </div>

        <div className="space-y-4">
          <section className="tarjeta p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
              <History className="size-4 text-slate-500" /> Historial
            </h2>
            {c.historial.length === 0 ? (
              <p className="text-sm text-slate-500">Sin movimientos registrados.</p>
            ) : (
              <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[13px] before:w-px before:bg-slate-200">
                {c.historial.map((e) => (
                  <li key={e.id} className="relative flex gap-3">
                    <span className={`z-10 grid size-7 shrink-0 place-items-center rounded-full ring-4 ring-white ${COLOR_EVENTO[e.type] ?? 'bg-slate-100 text-slate-600'}`}>
                      {ICONO_EVENTO[e.type] ?? <Clock className="size-3.5" />}
                    </span>
                    <div className="min-w-0 pt-0.5 text-sm">
                      <p className="text-slate-800">
                        <b className="font-semibold">{e.user_name ?? 'Alguien'}</b> {e.message.charAt(0).toLowerCase() + e.message.slice(1)}
                      </p>
                      <p className="text-xs text-slate-500">
                        {hace(e.created_at) === fecha(e.created_at) ? fecha(e.created_at) : `${hace(e.created_at)} · ${fecha(e.created_at)}`}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="tarjeta divide-y divide-slate-100 overflow-hidden">
            <Link to={`/carros/${c.id}/etiqueta`} className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
              <QrCode className="size-4 text-slate-500" /> Imprimir etiqueta con código QR
            </Link>
            {puede('carros.eliminar') && (
              <button onClick={() => setModal('eliminar')} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-red-700 hover:bg-red-50">
                <Trash2 className="size-4" /> Eliminar del inventario
              </button>
            )}
          </section>
          <p className="px-1 text-xs text-slate-500">
            Dado de alta {c.created_by_name ? `por ${c.created_by_name} ` : ''}el {fecha(c.created_at)}
          </p>
        </div>
      </div>

      <ModalSalida carro={c} abierto={modal === 'salida'} cerrar={cerrar} hecho={hecho} />
      <ModalConfirmar
        abierto={modal === 'llegada'}
        cerrar={cerrar}
        hecho={hecho}
        titulo="Confirmar llegada"
        texto={`Confirma que el carro ya está en ${c.transito?.to_agency_name}.`}
        boton="Sí, ya llegó"
        ruta={`/carros/${c.id}/llegada`}
        conNota
      />
      <ModalConfirmar
        abierto={modal === 'cancelar'}
        cerrar={cerrar}
        hecho={hecho}
        titulo="Cancelar traslado"
        texto={`El carro se quedará registrado en ${c.agency_name ?? 'su agencia de origen'}, como si nunca hubiera salido.`}
        boton="Cancelar traslado"
        ruta={`/carros/${c.id}/cancelar-salida`}
        peligro
      />
      <ModalConfirmar
        abierto={modal === 'eliminar'}
        cerrar={cerrar}
        hecho={() => navegar('/', { replace: true })}
        titulo="Eliminar carro"
        texto="El carro dejará de aparecer en el inventario. Úsalo solo si se dio de alta por error; si se vendió, mejor cambia su estado a «Vendido»."
        boton="Eliminar"
        ruta={`/carros/${c.id}`}
        metodo="DELETE"
        peligro
      />
      {fotoGrande && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setFotoGrande(null)}>
          <img src={urlFoto(fotoGrande)} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
    </div>
  );
}

function TarjetaUbicacion({ carro: c, abrir }: { carro: TCarro; abrir: (m: 'salida' | 'llegada' | 'cancelar') => void }) {
  const { puede } = useSesion();
  const t = c.transito;
  if (t) {
    const tarde = horasDesde(t.started_at) > 24;
    return (
      <section className="overflow-hidden rounded-2xl border border-sky-200 bg-sky-50">
        <div className="p-4">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-sky-700 uppercase">
            <Truck className="size-4" /> En camino
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 text-lg font-bold text-slate-900">
            <span className="text-slate-500">{t.from_agency_name ?? '—'}</span>
            <ArrowRight className="size-5 text-sky-600" />
            <span>{t.to_agency_name}</span>
          </div>
          <p className="mt-1 text-sm text-slate-700">
            Lo lleva <b>{t.driver_name ?? 'alguien'}</b> · salió {hace(t.started_at)}
          </p>
          {t.notes && <p className="mt-1 text-sm text-slate-600">“{t.notes}”</p>}
          {tarde && (
            <p className="mt-2 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-medium text-amber-900">
              Lleva más de un día en camino. Confirma si ya llegó.
            </p>
          )}
        </div>
        {puede('carros.mover') && (
          <div className="flex gap-2 border-t border-sky-200 bg-white/60 p-3">
            <button className="btn-primario flex-1" onClick={() => abrir('llegada')}>
              <Check className="size-4" /> Confirmar llegada
            </button>
            <button className="btn-secundario" onClick={() => abrir('cancelar')}>
              <Undo2 className="size-4" /> <span className="hidden sm:inline">Cancelar</span>
            </button>
          </div>
        )}
      </section>
    );
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-marca-200 bg-marca-50">
      <div className="flex items-center gap-3 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-marca-700 ring-1 ring-marca-200">
          <MapPin className="size-5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-bold tracking-wider text-marca-700 uppercase">Está en</div>
          <div className="truncate text-lg font-bold text-slate-900">{c.agency_name ?? 'Sin agencia'}</div>
        </div>
      </div>
      {puede('carros.mover') && (
        <div className="border-t border-marca-200 bg-white/60 p-3">
          <button className="btn-azul w-full" onClick={() => abrir('salida')}>
            <Truck className="size-4" /> Registrar salida a otra agencia
          </button>
        </div>
      )}
    </section>
  );
}

function Galeria({ carro: c, alCambiar, abrir }: { carro: TCarro; alCambiar: () => void; abrir: (id: string) => void }) {
  const { puede } = useSesion();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const puedeSubir = puede('carros.editar') || puede('carros.agregar');

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setError(null);
    setSubiendo(archivos.length);
    try {
      for (const a of Array.from(archivos)) {
        const blob = await reducirImagen(a);
        await api(`/carros/${c.id}/fotos`, { method: 'POST', raw: blob, tipo: 'image/jpeg' });
        setSubiendo((n) => n - 1);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubiendo(0);
      if (entrada.current) entrada.current.value = '';
      alCambiar();
    }
  }

  async function portada(foto: string) {
    await api(`/carros/${c.id}/portada`, { method: 'PUT', body: { foto } }).catch((e) => setError(e.message));
    alCambiar();
  }

  async function borrar(foto: string) {
    if (!confirm('¿Borrar esta foto?')) return;
    await api(`/carros/${c.id}/fotos/${foto}`, { method: 'DELETE' }).catch((e) => setError(e.message));
    alCambiar();
  }

  const ordenadas = [...c.fotos].sort((a, b) => (a.id === c.cover_photo_id ? -1 : b.id === c.cover_photo_id ? 1 : 0));

  return (
    <section>
      {ordenadas.length === 0 ? (
        <div className="relative overflow-hidden rounded-2xl">
          <FotoCarro fotoId={null} color={c.color} className="aspect-[16/9] w-full" />
          {puedeSubir && (
            <button
              onClick={() => entrada.current?.click()}
              className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-white/80 py-2.5 text-sm font-semibold text-slate-800 backdrop-blur hover:bg-white"
            >
              <Camera className="size-4" /> Agregar fotos (opcional)
            </button>
          )}
        </div>
      ) : (
        <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
          {ordenadas.map((f) => (
            <div key={f.id} className="group relative w-[85%] shrink-0 snap-center sm:w-[60%]">
              <button className="block w-full" onClick={() => abrir(f.id)}>
                <img src={urlFoto(f.id)} alt="" className="aspect-[4/3] w-full rounded-2xl bg-slate-200 object-cover" />
              </button>
              {f.id === c.cover_photo_id && (
                <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">Portada</span>
              )}
              {puede('carros.editar') && (
                <div className="absolute top-2 right-2 flex gap-1.5">
                  {f.id !== c.cover_photo_id && (
                    <button onClick={() => portada(f.id)} className="grid size-8 place-items-center rounded-full bg-black/55 text-white" aria-label="Usar como portada" title="Usar como portada">
                      <Star className="size-4" />
                    </button>
                  )}
                  <button onClick={() => borrar(f.id)} className="grid size-8 place-items-center rounded-full bg-black/55 text-white" aria-label="Borrar foto" title="Borrar foto">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
          {puedeSubir && (
            <button
              onClick={() => entrada.current?.click()}
              className="grid aspect-[4/3] w-40 shrink-0 snap-center place-items-center rounded-2xl border-2 border-dashed border-slate-300 text-slate-500 hover:bg-white"
            >
              <span className="flex flex-col items-center gap-1 text-sm font-medium">
                <ImagePlus className="size-6" /> Agregar
              </span>
            </button>
          )}
        </div>
      )}
      {subiendo > 0 && (
        <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
          <LoaderCircle className="size-4 animate-spin" /> Subiendo {subiendo} foto(s)…
        </p>
      )}
      {error && (
        <div className="mt-2">
          <MensajeError texto={error} />
        </div>
      )}
      <input ref={entrada} type="file" accept="image/*" multiple hidden onChange={(e) => subir(e.target.files)} />
    </section>
  );
}

function CambioEstado({ carro, alCambiar }: { carro: TCarro; alCambiar: () => void }) {
  const [guardando, setGuardando] = useState<EstadoCarro | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function cambiar(status: EstadoCarro) {
    if (status === carro.status) return;
    setGuardando(status);
    setError(null);
    try {
      await api(`/carros/${carro.id}`, { method: 'PUT', body: { status } });
      alCambiar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(null);
    }
  }
  return (
    <section className="tarjeta p-4">
      <h2 className="mb-2.5 text-sm font-semibold text-slate-700">Cambiar estado</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ESTADOS_CARRO.map((e) => (
          <button
            key={e.valor}
            onClick={() => cambiar(e.valor)}
            disabled={!!guardando}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ring-1 ring-inset transition ${
              carro.status === e.valor ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
            }`}
          >
            {guardando === e.valor && <LoaderCircle className="size-3.5 animate-spin" />}
            {e.nombre}
          </button>
        ))}
      </div>
      {error && (
        <div className="mt-2">
          <MensajeError texto={error} />
        </div>
      )}
    </section>
  );
}

function ModalSalida({ carro, abierto, cerrar, hecho }: { carro: TCarro; abierto: boolean; cerrar: () => void; hecho: () => void }) {
  const { yo } = useSesion();
  const agencias = useAgencias().filter((a) => a.id !== carro.agency_id);
  const personas = useDirectorio();
  const [destino, setDestino] = useState('');
  const [chofer, setChofer] = useState<string>('yo');
  const [otro, setOtro] = useState('');
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      await api(`/carros/${carro.id}/salida`, {
        body: {
          to_agency_id: destino,
          driver_id: chofer === 'yo' ? yo?.id : chofer === 'otro' ? null : chofer,
          driver_name: chofer === 'otro' ? otro : null,
          notes: notas,
        },
      });
      setDestino('');
      setNotas('');
      hecho();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Registrar salida" abierto={abierto} cerrar={cerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
          <b className="text-slate-900">{tituloCarro(carro)}</b> sale de <b className="text-slate-900">{carro.agency_name ?? '—'}</b>. Quedará como
          «en camino» hasta que alguien confirme que llegó.
        </p>
        <Campo etiqueta="¿A qué agencia va?">
          <select className="entrada" required value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="" disabled>
              Elegir agencia…
            </option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="¿Quién se lo lleva?">
          <select className="entrada" value={chofer} onChange={(e) => setChofer(e.target.value)}>
            <option value="yo">Yo ({yo?.name})</option>
            {personas
              .filter((p) => p.id !== yo?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.agency_name ? ` · ${p.agency_name}` : ''}
                </option>
              ))}
            <option value="otro">Otra persona (escribir nombre)</option>
          </select>
        </Campo>
        {chofer === 'otro' && (
          <Campo etiqueta="Nombre de quien se lo lleva">
            <input className="entrada" required value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="Ej. Chofer de traslados" />
          </Campo>
        )}
        <Campo etiqueta="Nota (opcional)">
          <input className="entrada" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. Para prueba de manejo, llaves en guantera…" />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn-azul w-full py-3" disabled={enviando || !destino}>
          {enviando ? <LoaderCircle className="size-4 animate-spin" /> : <Truck className="size-4" />} Registrar salida
        </button>
      </form>
    </Modal>
  );
}

function ModalConfirmar(props: {
  abierto: boolean;
  cerrar: () => void;
  hecho: () => void;
  titulo: string;
  texto: string;
  boton: string;
  ruta: string;
  metodo?: string;
  peligro?: boolean;
  conNota?: boolean;
}) {
  const [enviando, setEnviando] = useState(false);
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function confirmar() {
    setEnviando(true);
    setError(null);
    try {
      await api(props.ruta, { method: props.metodo ?? 'POST', body: props.conNota ? { notes: nota } : {} });
      setNota('');
      props.hecho();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Modal titulo={props.titulo} abierto={props.abierto} cerrar={props.cerrar}>
      <p className="text-sm text-slate-600">{props.texto}</p>
      {props.conNota && (
        <div className="mt-4">
          <Campo etiqueta="Nota (opcional)">
            <input className="entrada" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Llegó sin detalles" />
          </Campo>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <MensajeError texto={error} />
        </div>
      )}
      <div className="mt-5 flex gap-2">
        <button className="btn-secundario flex-1" onClick={props.cerrar}>
          Volver
        </button>
        <button className={`${props.peligro ? 'btn bg-red-600 text-white hover:bg-red-700' : 'btn-primario'} flex-1`} onClick={confirmar} disabled={enviando}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />}
          {props.boton}
        </button>
      </div>
    </Modal>
  );
}

