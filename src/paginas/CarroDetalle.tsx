import {
  ArrowRight,
  BadgePercent,
  Eye,
  Camera,
  CarFront,
  Check,
  CircleAlert,
  Clock,
  History,
  ImagePlus,
  Info,
  LoaderCircle,
  MapPin,
  MapPinned,
  Pencil,
  QrCode,
  Star,
  Trash2,
  Truck,
  Undo2,
  Handshake,
  BadgeDollarSign,
  Share2,
  MessageCircle,
  Copy,
  ListChecks,
  CloudOff,
  PackageCheck,
  FileText,
  Wallet,
  Wrench,
  Gauge,
  Calculator,
  Key,
  Sparkles,
  DoorOpen,
  ShieldAlert,
  ArrowRightLeft,
  Contact,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { administraPersonal } from '../../shared/roles';
import { HORAS_DEMORA, motivoNoCancelar, motivoNoConfirmar, motivoNoEstado, motivoNoFotos, motivoNoMarca, motivoNoPrecio, type DatosTraslado } from '../../shared/reglas';
import { ESTADOS_CARRO, type CarroDetalle as TCarro, type EstadoCarro, type Reporte } from '../../shared/tipos';
import type { Expediente } from '../../shared/tipos';
import { api, ErrorApi, urlFoto } from '../api';
import { PieFormulario, useEnviar } from '../apoyo';
import { DanosAuto, Medidor, PedirAuto } from '../carro/Cuidado';
import { ModalCliente } from './Prospectos';
import { AccionesVenta, CostosAuto, EntregaAuto, LugarYLlaves, OrdenesAuto, PapelesAuto, PreparacionAuto, PruebaEnCurso } from '../carro/Secciones';
import { Campo, Cargando, EnlaceLugar, EnlacePersona, Encabezado, FotoCarro, InsigniaCondicion, InsigniaDias, InsigniaEstado, MensajeError, Modal, useConfirmar } from '../componentes/ui';
import { IconoUbicacion, nombreTipo, OpcionesUbicacion } from '../componentes/Ubicaciones';
import { useAgencias, useDirectorio } from '../datos';
import { BotonesLlegar } from './Ubicaciones';
import { useSesion } from '../sesion';
import { fecha, hace, horasDesde, numero, precio, reducirImagen, tituloCarro, useDatos } from '../util';
import { enlaceAuto, fichaDesdeCarro } from '../publico/enlaces';
import { enviarOGuardar, usePendientes } from '../pendientes';

const ICONO_EVENTO: Record<string, ReactNode> = {
  creado: <CarFront className="size-3.5" />,
  salida: <Truck className="size-3.5" />,
  llegada: <Check className="size-3.5" />,
  cancelado: <Undo2 className="size-3.5" />,
  ubicacion: <MapPin className="size-3.5" />,
  reporte: <CircleAlert className="size-3.5" />,
  editado: <Pencil className="size-3.5" />,
  precio: <BadgeDollarSign className="size-3.5" />,
  estado: <Star className="size-3.5" />,
  eliminado: <Trash2 className="size-3.5" />,
  conteo: <ListChecks className="size-3.5" />,
  venta: <Handshake className="size-3.5" />,
  entrega: <PackageCheck className="size-3.5" />,
  papeles: <FileText className="size-3.5" />,
  gasto: <Wallet className="size-3.5" />,
  taller: <Wrench className="size-3.5" />,
  cita: <Gauge className="size-3.5" />,
  cotizacion: <Calculator className="size-3.5" />,
  llaves: <Key className="size-3.5" />,
  preparacion: <Sparkles className="size-3.5" />,
  caseta: <DoorOpen className="size-3.5" />,
  dano: <ShieldAlert className="size-3.5" />,
  solicitud: <ArrowRightLeft className="size-3.5" />,
};

const COLOR_EVENTO: Record<string, string> = {
  precio: 'bg-exito-100 text-exito-700',
  salida: 'bg-violet-100 text-violet-700',
  llegada: 'bg-exito-100 text-exito-700',
  cancelado: 'bg-amber-100 text-amber-700',
  creado: 'bg-violet-100 text-violet-700',
  reporte: 'bg-orange-100 text-orange-700',
  ubicacion: 'bg-orange-100 text-orange-700',
  conteo: 'bg-sky-100 text-sky-700',
  venta: 'bg-amber-100 text-amber-800',
  entrega: 'bg-exito-100 text-exito-700',
  taller: 'bg-orange-100 text-orange-700',
  cita: 'bg-sky-100 text-sky-700',
  cotizacion: 'bg-marca-100 text-marca-700',
  llaves: 'bg-oro-100 text-oro-700',
  preparacion: 'bg-violet-100 text-violet-700',
  caseta: 'bg-red-100 text-red-700',
  dano: 'bg-red-100 text-red-700',
  solicitud: 'bg-violet-100 text-violet-700',
};

type ModalAbierto = 'salida' | 'llegada' | 'cancelar' | 'eliminar' | 'aviso' | null;

function datosTraslado(c: TCarro): DatosTraslado | null {
  const t = c.transito;
  return t
    ? { to_agency_id: t.to_agency_id, to_agency_name: t.to_agency_name, to_agency_kind: t.to_agency_kind, driver_id: t.driver_id, started_by_id: t.started_by_id }
    : null;
}

export function CarroDetalle() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { yo, puede, puedeCarro, usa } = useSesion();
  const { datos: c, error, cargando, recargar } = useDatos(() => api<TCarro>(`/carros/${id}`), [id], 20_000);
  const { datos: exp, recargar: recargarExp } = useDatos(() => api<Expediente>(`/carros/${id}/expediente`), [id], 20_000);
  // «?hacer=salida» abre el auto con eso listo: así llega quien lo buscó por sus placas
  const [params, setParams] = useSearchParams();
  const [hacer] = useState(params.get('hacer'));
  useEffect(() => {
    if (params.has('hacer')) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [modal, setModal] = useState<ModalAbierto>(hacer === 'salida' || hacer === 'llegada' ? hacer : null);
  const [anotarDano, setAnotarDano] = useState(hacer === 'dano');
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
    refrescar();
  };
  const refrescar = () => {
    recargar(true);
    recargarExp(true);
  };
  const seccion = { carro: c, exp, alCambiar: refrescar };

  const datosFicha: [string, ReactNode][] = [
    ['Es de (agencia)', c.home_agency_name && <EnlaceLugar id={c.home_agency_id} nombre={c.home_agency_name} />],
    [
      'En inventario',
      c.status === 'vendido' ? null : (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <InsigniaDias desde={c.created_at} />
          <span className="text-sm font-normal text-slate-500">desde el {FECHA_CORTA.format(new Date(c.created_at))}</span>
        </span>
      ),
    ],
    ['No. inventario', c.stock_number],
    [
      'Placas',
      (c.plates || c.plates_photo_id) && (
        <span className="flex flex-wrap items-center gap-2">
          {c.plates}
          {c.plates_photo_id && (
            <button onClick={() => setFotoGrande(c.plates_photo_id)} aria-label="Ver la foto de las placas">
              <img src={urlFoto(c.plates_photo_id)} alt="Foto de las placas" className="h-9 w-16 rounded-md object-cover ring-1 ring-slate-200" />
            </button>
          )}
        </span>
      ),
    ],
    ['Número de serie (VIN)', c.vin && <span className="font-mono text-[13px] break-all">{c.vin}</span>],
    ['Año', c.year],
    ['Versión', c.version],
    ['Color', c.color],
    ['Kilometraje', c.mileage !== null ? `${numero(c.mileage)} km` : null],
    ['Transmisión', c.transmission],
  ];
  const avisosAbiertos = c.reportes.filter((r) => r.status === 'abierto');

  return (
    <div className="pb-6">
      <Encabezado
        titulo={tituloCarro(c)}
        subtitulo={
          <span className="inline-flex items-center gap-2">
            <InsigniaCondicion condicion={c.condition} />
            {c.version}
          </span>
        }
        atras
        acciones={
          <>
            <BotonCompartir carro={c} />
            {puedeCarro('carros.editar', c.condition) && (
              <Link to={`/carros/${c.id}/editar`} className="btn-secundario px-3" aria-label="Editar">
                <Pencil className="size-4" />
                <span className="hidden sm:inline">Editar</span>
              </Link>
            )}
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Galeria carro={c} alCambiar={refrescar} abrir={setFotoGrande} />
          {c.prueba ? <PruebaEnCurso {...seccion} /> : <TarjetaUbicacion carro={c} abrir={setModal} />}
          <LugarYLlaves carro={c} alCambiar={refrescar} abierto={hacer === 'llaves'} />
          {usa('solicitudes') && <PedirAuto carro={c} alCambiar={refrescar} />}
          <PrecioAuto carro={c} alCambiar={refrescar} inicial={hacer === 'precio'} />
          <AvisoVenta carro={c} />
          {usa('preparacion') && <PreparacionAuto {...seccion} />}
          <EntregaAuto {...seccion} />
          <AccionesVenta {...seccion} abierto={hacer === 'cita'} />
          {usa('danos') && <DanosAuto carro={c} alCambiar={refrescar} anotar={anotarDano} setAnotar={setAnotarDano} />}
          <Avisos carro={c} avisos={avisosAbiertos} alCambiar={refrescar} avisar={() => setModal('aviso')} />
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
            {c.condition === 'seminuevo' && !c.plates && !c.plates_photo_id && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                <b>Faltan sus placas.</b> {puedeCarro('carros.editar', c.condition) ? <Link to={`/carros/${c.id}/editar`} className="font-semibold underline">Escríbelas o sube su foto</Link> : 'Avísale a un valuador o a tu gerente.'}
              </p>
            )}
            <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
              <Eye className="mt-px size-3.5 shrink-0" />
              {c.seen_at ? (
                <span>
                  Visto en patio {hace(c.seen_at)}
                  {c.seen_agency_name ? ` en ${c.seen_agency_name}` : ''}
                  {c.seen_by_name ? ` por ${c.seen_by_name}` : ''} (conteo de patio o llegada confirmada).
                </span>
              ) : (
                <span>Nadie lo ha confirmado en un conteo de patio todavía.</span>
              )}
            </p>
            {c.notes && (
              <div className="mt-4 rounded-xl bg-amber-50/70 p-3 text-sm whitespace-pre-line text-slate-800 ring-1 ring-amber-100">
                <div className="mb-1 text-xs font-semibold text-amber-800">Notas</div>
                {c.notes}
              </div>
            )}
          </section>
          {(puedeCarro('carros.editar', c.condition) || puede('carros.vender')) && !c.delivered_at && <CambioEstado carro={c} alCambiar={refrescar} />}
          {usa('papeles') && <PapelesAuto {...seccion} />}
          {usa('taller') && <OrdenesAuto {...seccion} />}
          <CostosAuto {...seccion} />
          <AlEscanear carro={c} alCambiar={refrescar} />
          {(c.delivered_at || c.status === 'vendido') && c.fotos.length > 0 && !!yo && administraPersonal(yo) && (
            <label className="tarjeta flex items-start gap-3 p-4 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-marca-700"
                checked={c.no_borrar}
                onChange={(e) => api(`/carros/${c.id}/no-borrar`, { method: 'PUT', body: { si: e.target.checked } }).finally(refrescar)}
              />
              <span>
                <b className="block text-slate-900">No borrar sus fotos</b>
                <span className="text-slate-600">Márcalo si hay una queja o un seguro. Si no, se borran al cumplir su plazo y queda la portada.</span>
              </span>
            </label>
          )}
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
                        <EnlacePersona id={e.user_id} nombre={e.user_name} className="font-semibold" /> {e.message.charAt(0).toLowerCase() + e.message.slice(1)}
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
            {usa('prospectos') && puede('carros.vender') && c.status !== 'vendido' && <BotonCliente carro={c} />}
            <Link to={`/carros/${c.id}/etiqueta`} className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
              <QrCode className="size-4 text-slate-500" /> Etiqueta con código QR
            </Link>
            <Link to={`/movimientos?q=${encodeURIComponent(c.stock_number ?? c.plates ?? c.model)}`} className="flex items-center gap-3 px-4 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50">
              <Truck className="size-4 text-slate-500" /> Ver sus traslados en la bitácora
            </Link>
            {puedeCarro('carros.eliminar', c.condition) && (
              <button onClick={() => setModal('eliminar')} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-red-700 hover:bg-red-50">
                <Trash2 className="size-4" /> Quitar del inventario
              </button>
            )}
          </section>
          <p className="px-1 text-xs text-slate-500">
            Dado de alta {c.created_by_name && (
              <>
                por <EnlacePersona id={c.created_by_id} nombre={c.created_by_name} />{' '}
              </>
            )}
            el {fecha(c.created_at)}
          </p>
        </div>
      </div>

      <ModalSalida carro={c} abierto={modal === 'salida' && !c.transito && !c.delivered_at && !c.prueba} cerrar={cerrar} hecho={hecho} refrescar={refrescar} />
      <ModalAviso carro={c} abierto={modal === 'aviso'} cerrar={cerrar} hecho={hecho} />
      <ModalConfirmar
        abierto={modal === 'llegada' && !!c.transito}
        cerrar={cerrar}
        hecho={(conDano) => (hecho(), conDano && setAnotarDano(true))}
        conMedidor
        conDano={usa('danos')}
        refrescar={refrescar}
        titulo="Confirmar llegada"
        texto={`Confirma que el carro ya está físicamente en ${c.transito?.to_agency_name}. Quedará registrado que tú lo recibiste.`}
        boton="Sí, ya llegó"
        ruta={`/carros/${c.id}/llegada`}
        cuerpo={{ movimiento: c.transito?.id }}
        guardarSinSenal={{ titulo: `Llegada del ${tituloCarro(c)} a ${c.transito?.to_agency_name ?? 'su destino'}`, carro_id: c.id }}
        conNota
      />
      <ModalConfirmar
        abierto={modal === 'cancelar'}
        cerrar={cerrar}
        hecho={hecho}
        refrescar={refrescar}
        titulo="Cancelar traslado"
        texto={`Úsalo si el carro nunca salió. Se quedará registrado en ${c.agency_name ?? 'su agencia de origen'} y el traslado queda en la bitácora como cancelado.`}
        boton="Cancelar traslado"
        ruta={`/carros/${c.id}/cancelar-salida`}
        cuerpo={{ movimiento: c.transito?.id }}
        conNota
        peligro
      />
      <ModalConfirmar
        abierto={modal === 'eliminar'}
        cerrar={cerrar}
        hecho={() => navegar('/', { replace: true })}
        titulo="Quitar del inventario"
        texto="El carro dejará de aparecer en el inventario y quedará en el registro de altas y bajas con tu nombre y el motivo. Si se vendió, mejor cambia su estado a «Vendido»."
        boton="Quitar"
        ruta={`/carros/${c.id}`}
        metodo="DELETE"
        conMotivo="¿Por qué se quita? *"
        peligro
      />
      {fotoGrande && (
        <button className="fixed inset-0 z-50 grid place-items-center bg-black/90 p-4" onClick={() => setFotoGrande(null)} aria-label="Cerrar foto">
          <img src={urlFoto(fotoGrande)} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </button>
      )}
    </div>
  );
}

/** Cuánto cuesta, y quién lo cambió la última vez. Lo pone el asesor, el valuador o un gerente. */
function PrecioAuto({ carro: c, alCambiar, inicial }: { carro: TCarro; alCambiar: () => void; inicial: boolean }) {
  const { yo } = useSesion();
  const { enviando, error, setError, enviar } = useEnviar();
  const [abierto, setAbierto] = useState(inicial && !!yo && !motivoNoPrecio(yo, c));
  const [f, setF] = useState({ precio: c.price === null ? '' : String(c.price), razon: '' });
  if (c.status === 'vendido') return null;
  const motivo = yo ? motivoNoPrecio(yo, c) : 'Inicia sesión';
  const ultimo = c.historial.find((e) => e.type === 'precio');
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price && (!c.promo_until || c.promo_until >= DIA_MX());
  return (
    <section className="tarjeta flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-slate-700">Precio</h2>
        <p className="text-2xl font-extrabold tracking-tight text-slate-900 tabular-nums">
          {c.price === null ? 'Sin precio' : precio(oferta ? c.sale_price : c.price)}
          {oferta && <s className="ml-2 text-base font-semibold text-slate-500">{precio(c.price)}</s>}
        </p>
        <p className="text-xs text-slate-500">
          {ultimo ? (
            <>
              Lo cambió <EnlacePersona id={ultimo.user_id} nombre={ultimo.user_name} /> {hace(ultimo.created_at)}
            </>
          ) : (
            motivo
          )}
        </p>
      </div>
      {!motivo && (
        <button
          className="btn-secundario"
          onClick={() => {
            setError(null);
            setF({ precio: c.price === null ? '' : String(c.price), razon: '' });
            setAbierto(true);
          }}
        >
          <BadgeDollarSign className="size-4" /> {c.price === null ? 'Poner precio' : 'Cambiar precio'}
        </button>
      )}
      <Modal titulo={c.price === null ? 'Poner precio' : 'Cambiar precio'} abierto={abierto} cerrar={() => setAbierto(false)}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await enviar(() => api(`/carros/${c.id}/precio`, { method: 'PUT', body: { price: f.precio, reason: f.razon, antes: c.price } }))) setAbierto(false);
            alCambiar();
          }}
        >
          <Campo etiqueta="Precio (MXN)">
            <input className="entrada text-lg font-bold" inputMode="numeric" required maxLength={14} value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder="Ej. 249900" />
          </Campo>
          <Campo etiqueta="¿Por qué? (opcional)" ayuda="Queda en el historial con tu nombre, y se le avisa al gerente.">
            <input className="entrada" maxLength={200} value={f.razon} onChange={(e) => setF({ ...f, razon: e.target.value })} placeholder="Ej. Se ajustó al mercado" />
          </Campo>
          <PieFormulario error={error} enviando={enviando} cancelar={() => setAbierto(false)} boton="Guardar precio" />
        </form>
      </Modal>
    </section>
  );
}

/** Un cliente preguntó por este auto: entra a seguimiento. */
function BotonCliente({ carro: c }: { carro: TCarro }) {
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button onClick={() => setAbierto(true)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50">
        <Contact className="size-4 text-slate-500" /> Un cliente preguntó por él
      </button>
      {abierto && <ModalCliente carro={{ id: c.id, label: tituloCarro(c) }} cerrar={() => setAbierto(false)} hecho={(id) => navegar(`/prospectos/${id}`)} />}
    </>
  );
}

function TarjetaUbicacion({ carro: c, abrir }: { carro: TCarro; abrir: (m: ModalAbierto) => void }) {
  const { yo, puede } = useSesion();
  const t = c.transito;
  const dt = datosTraslado(c);
  // Lo registrado sin señal para este carro: mientras no se envíe, no se registra otro movimiento encima
  const guardados = usePendientes().cola.filter((p) => p.carro_id === c.id);
  const espera = guardados.length > 0 && (
    <div className="flex items-start gap-2 border-t border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      <CloudOff className="mt-0.5 size-4 shrink-0 text-amber-700" />
      <p>
        <b>{guardados.map((g) => g.titulo).join(' · ')}</b>: guardado en este teléfono sin señal. Se enviará solo cuando vuelva la señal, y entonces se verá aquí.
      </p>
    </div>
  );
  if (t && dt && yo) {
    const tarde = horasDesde(t.started_at) > HORAS_DEMORA;
    const noConfirmar = motivoNoConfirmar(yo, dt);
    const noCancelar = motivoNoCancelar(yo, dt);
    return (
      <section className="overflow-hidden rounded-2xl border border-violet-200 bg-violet-50">
        <div className="p-4">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-violet-700 uppercase">
            <Truck className="size-4" /> En camino
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 text-lg font-bold text-slate-900">
            <span className="text-slate-500">{t.from_agency_name ?? '—'}</span>
            <ArrowRight className="size-5 text-violet-600" />
            <EnlaceLugar id={t.to_agency_id} kind={t.to_agency_kind} nombre={t.to_agency_name} />
          </div>
          <dl className="mt-2 grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
            <div>
              <dt className="inline text-slate-500">Lo lleva: </dt>
              <dd className="inline font-semibold">
                <EnlacePersona id={t.driver_id} nombre={t.driver_name ?? 'alguien'} />
              </dd>
            </div>
            <div>
              <dt className="inline text-slate-500">Registró la salida: </dt>
              <dd className="inline font-semibold">
                <EnlacePersona id={t.started_by_id} nombre={t.started_by_name ?? '—'} />
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="inline text-slate-500">Salió: </dt>
              <dd className="inline">
                {hace(t.started_at)} · {fecha(t.started_at)}
              </dd>
            </div>
          </dl>
          {t.notes && <p className="mt-1 text-sm text-slate-600">“{t.notes}”</p>}
          <p className="mt-1 text-sm text-slate-700">
            {t.transfer ? (
              <>
                <b className="text-violet-800">Traspaso:</b> al llegar será de {t.to_agency_name}.
              </>
            ) : (
              <>
                Sigue siendo de <b>{c.home_agency_name ?? '—'}</b>.
              </>
            )}
          </p>
          {t.to_agency_lat !== null && (
            <div className="mt-2 flex flex-wrap gap-2">
              <BotonesLlegar lugar={{ lat: t.to_agency_lat, lng: t.to_agency_lng }} chico />
            </div>
          )}
          {tarde && (
            <p className="mt-2 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-medium text-amber-900">
              Lleva más de {HORAS_DEMORA} horas en camino. Confirmen si ya llegó o avisen dónde está.
            </p>
          )}
        </div>
        {espera}
        {!espera && puede('carros.mover') && (
          <div className="space-y-2 border-t border-violet-200 bg-white/60 p-3">
            <div className="flex gap-2">
              {!noConfirmar && (
                <button className="btn-primario flex-1" onClick={() => abrir('llegada')}>
                  <Check className="size-4" /> Confirmar llegada
                </button>
              )}
              {!noCancelar && (
                <button className={noConfirmar ? 'btn-secundario flex-1' : 'btn-secundario'} onClick={() => abrir('cancelar')}>
                  <Undo2 className="size-4" /> <span className={noConfirmar ? '' : 'hidden sm:inline'}>Cancelar traslado</span>
                </button>
              )}
            </div>
            {noConfirmar && (
              <p className="flex items-start gap-2 text-xs text-slate-600">
                <Info className="mt-0.5 size-3.5 shrink-0" /> {noConfirmar}
              </p>
            )}
          </div>
        )}
      </section>
    );
  }
  if (c.delivered_at) {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-100 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-slate-600 ring-1 ring-slate-200">
          <PackageCheck className="size-6" />
        </span>
        <div>
          <div className="text-xs font-bold tracking-wider text-slate-500 uppercase">Ya no está en la agencia</div>
          <div className="text-lg font-bold text-slate-900">Entregado a su dueño</div>
        </div>
      </section>
    );
  }
  const taller = c.agency_kind === 'taller';
  return (
    <section className={`overflow-hidden rounded-2xl border ${taller ? 'border-orange-200 bg-orange-50' : 'border-exito-200 bg-exito-50'}`}>
      <div className="flex items-center gap-3 p-4">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl bg-white ring-1 ${taller ? 'text-orange-700 ring-orange-200' : 'text-exito-700 ring-exito-200'}`}>
          <IconoUbicacion tipo={c.agency_kind} className="size-6" />
        </span>
        <div className="min-w-0">
          <div className={`text-xs font-bold tracking-wider uppercase ${taller ? 'text-orange-700' : 'text-exito-700'}`}>Está en {c.agency_kind && c.agency_kind !== 'agencia' ? `· ${nombreTipo(c.agency_kind)}` : ''}</div>
          <div className="truncate text-lg font-bold text-slate-900">
            {c.agency_id ? <EnlaceLugar id={c.agency_id} kind={c.agency_kind} nombre={c.agency_name} /> : 'Sin agencia'}
          </div>
          {c.home_agency_name && c.home_agency_id !== c.agency_id && (
            <div className="text-sm text-slate-600">
              Es de <EnlaceLugar id={c.home_agency_id} nombre={c.home_agency_name} className="font-bold" />
            </div>
          )}
        </div>
      </div>
      {c.agency_lat !== null && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          <BotonesLlegar lugar={{ lat: c.agency_lat, lng: c.agency_lng }} chico />
        </div>
      )}
      {espera}
      {!espera && puede('carros.mover') && (
        <div className={`border-t bg-white/60 p-3 ${taller ? 'border-orange-200' : 'border-exito-200'}`}>
          <button className="btn-azul w-full" onClick={() => abrir('salida')}>
            <Truck className="size-4" /> Registrar salida a otro lugar
          </button>
        </div>
      )}
    </section>
  );
}

function Avisos({ carro, avisos, alCambiar, avisar }: { carro: TCarro; avisos: Reporte[]; alCambiar: () => void; avisar: () => void }) {
  const { puede, yo } = useSesion();
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolver(r: Reporte, accion: 'confirmar' | 'descartar') {
    setTrabajando(r.id + accion);
    setError(null);
    try {
      await api(`/reportes/${r.id}`, { method: 'PUT', body: { accion } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrabajando(null);
      alCambiar();
    }
  }

  if (!avisos.length) {
    if (carro.delivered_at) return null;
    return (
      <button onClick={avisar} className="flex w-full items-center gap-2 rounded-xl px-1 text-left text-sm font-medium text-slate-600 hover:text-slate-900">
        <MapPinned className="size-4 text-orange-600" /> ¿Lo viste en otro lugar? Avisa sin cambiar nada
      </button>
    );
  }
  return (
    <section className="overflow-hidden rounded-2xl border border-orange-200 bg-orange-50">
      <div className="p-4">
        <h2 className="flex items-center gap-2 text-xs font-bold tracking-wider text-orange-800 uppercase">
          <CircleAlert className="size-4" /> Ubicación en duda
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          Alguien avisó que el carro no está donde dice la app. Nadie cambió nada todavía: {puede('reportes.resolver') ? 'tú puedes' : 'un encargado debe'} revisarlo.
        </p>
        <ul className="mt-3 space-y-2">
          {avisos.map((r) => (
            <li key={r.id} className="rounded-xl bg-white p-3 ring-1 ring-orange-200">
              <p className="text-sm text-slate-800">
                <b>{r.created_by_name ?? 'Alguien'}</b>{' '}
                {r.agency_name ? (
                  <>
                    lo vio en <b>{r.agency_name}</b>
                  </>
                ) : (
                  <>no lo encuentra donde dice la app</>
                )}{' '}
                <span className="text-slate-500">· {hace(r.created_at)}</span>
              </p>
              {r.notes && <p className="mt-0.5 text-sm text-slate-600">“{r.notes}”</p>}
              {puede('reportes.resolver') && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {r.agency_name && (
                    <button className="btn-primario px-3 py-1.5 text-xs" disabled={!!trabajando} onClick={() => resolver(r, 'confirmar')}>
                      {trabajando === r.id + 'confirmar' ? <LoaderCircle className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
                      Sí, está en {r.agency_name}
                    </button>
                  )}
                  <button className="btn-secundario px-3 py-1.5 text-xs" disabled={!!trabajando} onClick={() => resolver(r, 'descartar')}>
                    {trabajando === r.id + 'descartar' && <LoaderCircle className="size-3.5 animate-spin" />}
                    {r.agency_name ? 'No, la app está bien' : 'Ya apareció'}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {error && (
          <div className="mt-2">
            <MensajeError texto={error} />
          </div>
        )}
      </div>
      {!avisos.some((r) => r.created_by === yo?.id) && (
        <button onClick={avisar} className="w-full border-t border-orange-200 bg-white/60 px-4 py-2.5 text-left text-sm font-medium text-orange-900 hover:bg-white">
          Yo también lo vi en otro lugar…
        </button>
      )}
    </section>
  );
}

function Galeria({ carro: c, alCambiar, abrir }: { carro: TCarro; alCambiar: () => void; abrir: (id: string) => void }) {
  const { yo, puedeCarro } = useSesion();
  const { preguntar, dialogo } = useConfirmar();
  const entrada = useRef<HTMLInputElement>(null);
  const [subiendo, setSubiendo] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const puedeSubir = !!yo && !motivoNoFotos(yo, c);

  async function subir(archivos: FileList | null) {
    if (!archivos?.length) return;
    setError(null);
    setSubiendo(archivos.length);
    try {
      for (const a of Array.from(archivos)) {
        const blob = await reducirImagen(a);
        const { id } = await api<{ id: string }>(`/carros/${c.id}/fotos`, { method: 'POST', raw: blob, tipo: 'image/jpeg' });
        // En chico, para las listas. Si falla, la lista usa la grande
        await reducirImagen(blob, 480)
          .then((chica) => api(`/carros/${c.id}/fotos/${id}/chica`, { method: 'POST', raw: chica, tipo: 'image/jpeg' }))
          .catch(() => {});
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
    if (!(await preguntar('Borrar foto', '¿Seguro que quieres borrar esta foto?', 'Borrar', true))) return;
    await api(`/carros/${c.id}/fotos/${foto}`, { method: 'DELETE' }).catch((e) => setError(e.message));
    alCambiar();
  }

  const ordenadas = [...c.fotos].sort((a, b) => (a.id === c.cover_photo_id ? -1 : b.id === c.cover_photo_id ? 1 : 0));

  return (
    <section>
      {dialogo}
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
              {puedeCarro('carros.editar', c.condition) && (
                <div className="absolute top-2 right-2 flex gap-1.5">
                  {f.id !== c.cover_photo_id && (
                    <button onClick={() => portada(f.id)} className="grid size-9 place-items-center rounded-full bg-black/55 text-white" aria-label="Usar como portada" title="Usar como portada">
                      <Star className="size-4" />
                    </button>
                  )}
                  <button onClick={() => borrar(f.id)} className="grid size-9 place-items-center rounded-full bg-black/55 text-white" aria-label="Borrar foto" title="Borrar foto">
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

/** Lo que ve quien escanea el QR: si se muestra o no, precio de oferta y promoción. */
function AlEscanear({ carro: c, alCambiar }: { carro: TCarro; alCambiar: () => void }) {
  const { puedeCarro } = useSesion();
  const [editando, setEditando] = useState(false);
  const gestiona = puedeCarro('catalogo.gestionar', c.condition);
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
  const vencida = !!c.promo_until && c.promo_until < hoy;
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price && !vencida;
  const visible = !!c.published && c.status === 'disponible';
  const motivo = !c.published
    ? 'Quien escanee el QR verá que no está disponible.'
    : c.status !== 'disponible'
      ? `Quien escanee verá que no está disponible, porque está «${c.status === 'apartado' ? 'Apartado' : c.status === 'vendido' ? 'Vendido' : 'En taller'}».`
      : c.agency_kind === 'taller'
        ? 'Quien escanee verá que no está disponible mientras esté en un taller.'
        : null;
  return (
    <section className="tarjeta p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <QrCode className="size-4 text-marca-700" /> Al escanear el QR
        </h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${visible && !motivo ? 'bg-exito-100 text-exito-800' : 'bg-slate-200 text-slate-600'}`}>
          {visible && !motivo ? 'Se muestra' : 'No se muestra'}
        </span>
      </div>
      {motivo && <p className="mb-2 text-sm text-slate-600">{motivo}</p>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Precio que se ve</dt>
          <dd className="font-semibold text-slate-900">
            {oferta ? (
              <>
                <span className="mr-1.5 text-slate-400 line-through">{precio(c.price)}</span>
                <span className="text-exito-700">{precio(c.sale_price)}</span>
              </>
            ) : (
              (precio(c.price) ?? 'Sin precio')
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Promoción</dt>
          <dd className={c.promo_text && !vencida ? 'font-semibold text-exito-800' : 'text-slate-400'}>
            {c.promo_text ? (vencida ? `${c.promo_text} (vencida)` : c.promo_text) : '—'}
            {c.promo_until && !vencida && <span className="block text-xs font-normal text-slate-500">hasta el {c.promo_until}</span>}
          </dd>
        </div>
      </dl>
      {c.public_description && <p className="mt-2 text-sm text-slate-600">“{c.public_description}”</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link to={`/ficha/${c.id}`} className="btn-secundario px-3 py-1.5 text-xs">
          <Eye className="size-4" /> Ver lo que ve el visitante
        </Link>
        {gestiona && (
          <button className="btn-primario px-3 py-1.5 text-xs" onClick={() => setEditando(true)}>
            <BadgePercent className="size-4" /> Oferta y descripción
          </button>
        )}
      </div>
      {editando && (
        <ModalFicha
          carro={c}
          cerrar={() => setEditando(false)}
          hecho={() => {
            setEditando(false);
            alCambiar();
          }}
        />
      )}
    </section>
  );
}

export function ModalFicha({ carro: c, cerrar, hecho }: { carro: TCarro; cerrar: () => void; hecho: () => void }) {
  const [f, setF] = useState({
    published: !!c.published,
    sale_price: c.sale_price === null ? '' : String(c.sale_price),
    promo_text: c.promo_text ?? '',
    promo_until: c.promo_until ?? '',
    public_description: c.public_description ?? '',
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const oferta = Number(f.sale_price.replace(/[\s,$]/g, ''));
  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await api(`/carros/${c.id}/ficha`, { method: 'PUT', body: f });
      hecho();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  }
  return (
    <Modal titulo="Lo que se ve al escanear el QR" abierto cerrar={cerrar}>
      <form onSubmit={guardar} className="space-y-4">
        <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-5 accent-marca-700" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} />
          <span>
            <b>Mostrar la información del carro</b>
            <span className="block text-xs text-slate-500">Solo se muestra mientras está «Disponible» y en una agencia.</span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Precio de oferta" ayuda={`Precio normal: ${precio(c.price) ?? 'sin precio'}${oferta && c.price ? ` · descuento de ${precio(c.price - oferta)}` : ''}`}>
            <input className="entrada" inputMode="numeric" value={f.sale_price} onChange={(e) => setF({ ...f, sale_price: e.target.value })} placeholder="Vacío = sin oferta" />
          </Campo>
          <Campo etiqueta="Válido hasta" ayuda="Vacío = sin fecha de fin">
            <input className="entrada" type="date" value={f.promo_until} onChange={(e) => setF({ ...f, promo_until: e.target.value })} />
          </Campo>
        </div>
        <Campo etiqueta="Texto de promoción" ayuda="Se ve debajo del precio.">
          <input className="entrada" maxLength={120} value={f.promo_text} onChange={(e) => setF({ ...f, promo_text: e.target.value })} placeholder="Ej. Bono de $20,000 · Tasa preferencial" />
        </Campo>
        <Campo etiqueta="Descripción" ayuda="No pongas aquí datos internos: esto lo ve cualquier persona.">
          <textarea className="entrada min-h-24" maxLength={2000} value={f.public_description} onChange={(e) => setF({ ...f, public_description: e.target.value })} placeholder="Equipamiento, estado, por qué vale la pena…" />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn-primario w-full py-3" disabled={guardando}>
          {guardando && <LoaderCircle className="size-4 animate-spin" />} Guardar
        </button>
      </form>
    </Modal>
  );
}

const DIA_MX = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
const masDias = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(Date.now() + n * 86_400_000));
const FECHA_LARGA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fechaDia = (d: string) => FECHA_LARGA.format(new Date(`${d}T12:00:00Z`));

/** Si está apartado o vendido: para quién, quién y hasta cuándo. */
function AvisoVenta({ carro: c }: { carro: TCarro }) {
  if (c.status === 'apartado') {
    const hoy = DIA_MX();
    const vencido = !!c.reserved_until && c.reserved_until < hoy;
    const dias = c.reserved_until ? Math.round((Date.parse(`${c.reserved_until}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000) : null;
    return (
      <section className={`flex items-start gap-3 rounded-2xl border p-3.5 text-sm ${vencido ? 'border-red-200 bg-red-50 text-red-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
        <Handshake className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <b className="block text-[15px]">Apartado{c.reserved_for ? ` para ${c.reserved_for}` : ''}</b>
          <span className="block">
            {c.reserved_by_name && (
              <>
                Lo apartó <EnlacePersona id={c.reserved_by} nombre={c.reserved_by_name} className="font-semibold" />
                {' · '}
              </>
            )}
            {c.reserved_until
              ? vencido
                ? `venció el ${fechaDia(c.reserved_until)}`
                : dias === 0
                  ? 'vence hoy'
                  : `vence el ${fechaDia(c.reserved_until)}${dias === 1 ? ' (mañana)' : ''}`
              : 'sin fecha de vencimiento'}
          </span>
        </div>
      </section>
    );
  }
  if (c.status === 'vendido' && (c.sold_by_name || c.reserved_for)) {
    return (
      <section className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-100 p-3.5 text-sm text-slate-800">
        <BadgeDollarSign className="mt-0.5 size-5 shrink-0" />
        <div className="min-w-0">
          <b className="block text-[15px]">Vendido{c.reserved_for ? ` a ${c.reserved_for}` : ''}</b>
          <span className="block">
            {c.sold_by_name && (
              <>
                Lo vendió <EnlacePersona id={c.sold_by} nombre={c.sold_by_name} className="font-semibold" />
              </>
            )}
            {c.sold_price !== null && ` en ${precio(c.sold_price)}`}
            {c.sold_at && ` · ${fecha(c.sold_at)}`}
          </span>
        </div>
      </section>
    );
  }
  return null;
}

/** Cambiar el estado: apartar (cliente y vencimiento), vender (quién lo vendió), liberar o marcar en taller. */
function CambioEstado({ carro, alCambiar }: { carro: TCarro; alCambiar: () => void }) {
  const { yo } = useSesion();
  const personas = useDirectorio();
  const [guardando, setGuardando] = useState<EstadoCarro | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<'apartado' | 'vendido' | null>(null);
  const [f, setF] = useState({ cliente: '', hasta: '', nota: '', vendedor: '', precio: '' });

  async function enviar(status: EstadoCarro, extra: Record<string, unknown> = {}) {
    setGuardando(status);
    setError(null);
    try {
      await api(`/carros/${carro.id}/estado`, { body: { status, ...extra } });
      setModal(null);
      alCambiar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(null);
    }
  }
  function elegir(status: EstadoCarro) {
    if (status === 'apartado') {
      setF({ cliente: carro.reserved_for ?? '', hasta: carro.reserved_until ?? masDias(3), nota: '', vendedor: '', precio: '' });
      setModal('apartado');
    } else if (status === 'vendido') {
      const oferta = carro.sale_price !== null && carro.price !== null && carro.sale_price < carro.price && (!carro.promo_until || carro.promo_until >= DIA_MX());
      setF({ cliente: carro.reserved_for ?? '', hasta: '', nota: '', vendedor: carro.reserved_by ?? yo?.id ?? '', precio: String((oferta ? carro.sale_price : carro.price) ?? '') });
      setModal('vendido');
    } else if (status !== carro.status) enviar(status);
  }
  return (
    <section className="tarjeta p-4">
      <h2 className="mb-2.5 text-sm font-semibold text-slate-700">Estado del carro</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ESTADOS_CARRO.map((e) => {
          const motivo = yo ? motivoNoEstado(yo, carro, e.valor) : 'Inicia sesión';
          const actual = carro.status === e.valor;
          return (
            <button
              key={e.valor}
              onClick={() => elegir(e.valor)}
              disabled={!!guardando || (!!motivo && !actual)}
              title={motivo && !actual ? motivo : undefined}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold ring-1 ring-inset transition disabled:cursor-not-allowed disabled:opacity-40 ${
                actual ? 'bg-slate-900 text-white ring-slate-900 disabled:opacity-100' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              {guardando === e.valor && <LoaderCircle className="size-3.5 animate-spin" />}
              {actual && e.valor === 'apartado' ? 'Apartado ✎' : e.nombre}
            </button>
          );
        })}
      </div>
      {yo && !yo.permissions.includes('carros.editar') && (
        <p className="mt-2 text-xs text-slate-500">Puedes apartar, vender o liberar este carro. Marcarlo en taller lo hace quien edita carros.</p>
      )}
      {error && !modal && (
        <div className="mt-2">
          <MensajeError texto={error} />
        </div>
      )}

      <Modal titulo={carro.status === 'apartado' ? 'Cambiar el apartado' : `Apartar el ${tituloCarro(carro)}`} abierto={modal === 'apartado'} cerrar={() => setModal(null)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            enviar('apartado', { cliente: f.cliente, hasta: f.hasta || null, nota: f.nota });
          }}
        >
          <Campo etiqueta="¿Para qué cliente? *">
            <input className="entrada" required value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} placeholder="Nombre del cliente" maxLength={120} />
          </Campo>
          <Campo etiqueta="¿Hasta cuándo?" ayuda="Si no se concreta para esa fecha, la app te lo recuerda.">
            <input className="entrada" type="date" min={DIA_MX()} value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} />
          </Campo>
          <Campo etiqueta="Nota (opcional)">
            <input className="entrada" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. Dejó enganche de $10,000" maxLength={300} />
          </Campo>
          {error && <MensajeError texto={error} />}
          <div className="flex gap-2">
            <button type="button" className="btn-secundario flex-1" onClick={() => setModal(null)}>
              Cancelar
            </button>
            <button className="btn-primario flex-1" disabled={!!guardando}>
              {guardando && <LoaderCircle className="size-4 animate-spin" />} Apartar
            </button>
          </div>
        </form>
      </Modal>

      <Modal titulo={`Vender el ${tituloCarro(carro)}`} abierto={modal === 'vendido'} cerrar={() => setModal(null)}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            enviar('vendido', { cliente: f.cliente || null, vendedor_id: f.vendedor || null, nota: f.nota, precio: f.precio || null });
          }}
        >
          <Campo etiqueta="Cliente">
            <input className="entrada" value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} placeholder="Nombre del cliente" maxLength={120} />
          </Campo>
          <Campo etiqueta="¿En cuánto se vendió?" ayuda="Sirve para el reporte de ventas.">
            <input className="entrada" inputMode="numeric" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value })} placeholder="$" />
          </Campo>
          <Campo etiqueta="¿Quién lo vendió?" ayuda="Cuenta en sus ventas.">
            <select className="entrada" value={f.vendedor} onChange={(e) => setF({ ...f, vendedor: e.target.value })}>
              {yo && <option value={yo.id}>Yo ({yo.name})</option>}
              {personas
                .filter((p) => p.id !== yo?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.agency_name ? ` · ${p.agency_name}` : ''}
                  </option>
                ))}
            </select>
          </Campo>
          <Campo etiqueta="Nota (opcional)">
            <input className="entrada" value={f.nota} onChange={(e) => setF({ ...f, nota: e.target.value })} placeholder="Ej. Contado, entrega el viernes" maxLength={300} />
          </Campo>
          {error && <MensajeError texto={error} />}
          <div className="flex gap-2">
            <button type="button" className="btn-secundario flex-1" onClick={() => setModal(null)}>
              Cancelar
            </button>
            <button className="btn-primario flex-1" disabled={!!guardando}>
              {guardando && <LoaderCircle className="size-4 animate-spin" />} Marcar vendido
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function ModalSalida({ carro, abierto, cerrar, hecho, refrescar }: { carro: TCarro; abierto: boolean; cerrar: () => void; hecho: () => void; refrescar: () => void }) {
  const { yo } = useSesion();
  const agencias = useAgencias();
  const personas = useDirectorio();
  const [destino, setDestino] = useState('');
  const [cambiarEstado, setCambiarEstado] = useState(true);
  const [traspaso, setTraspaso] = useState(false);
  const lugarDestino = agencias.find((a) => a.id === destino);
  // Al mandarlo a un taller se sugiere "En taller"; al regresar de un taller a una agencia, "Disponible".
  const estadoSugerido =
    lugarDestino?.kind === 'taller' && carro.status !== 'taller'
      ? 'taller'
      : carro.agency_kind === 'taller' && lugarDestino && lugarDestino.kind !== 'taller' && carro.status === 'taller'
        ? 'disponible'
        : null;
  const traspasable = !!lugarDestino && (lugarDestino.kind === 'agencia' || lugarDestino.kind === 'bodega') && lugarDestino.id !== carro.home_agency_id;
  // Un nuevo solo puede ser de una agencia de su marca: a otra marca va de visita, sin traspaso
  const noMarca = traspasable && lugarDestino ? motivoNoMarca(carro, lugarDestino) : null;
  const puedeTraspaso = traspasable && !noMarca;
  const [chofer, setChofer] = useState<string>('yo');
  const [otro, setOtro] = useState('');
  const [notas, setNotas] = useState('');
  const [medida, setMedida] = useState({ km: '', fuel: '' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      // Sin señal se guarda en el teléfono y se envía sola al volver la conexión
      await enviarOGuardar(
        `/carros/${carro.id}/salida`,
        {
          to_agency_id: destino,
          desde: carro.agency_id,
          driver_id: chofer === 'yo' ? yo?.id : chofer === 'otro' ? null : chofer,
          driver_name: chofer === 'otro' ? otro : null,
          notes: notas,
          ...medida,
          estado: estadoSugerido && cambiarEstado ? estadoSugerido : null,
          traspaso: puedeTraspaso && traspaso,
        },
        { titulo: `Salida del ${tituloCarro(carro)} a ${lugarDestino?.name ?? 'otro lugar'}`, carro_id: carro.id },
      );
      setDestino('');
      setNotas('');
      setMedida({ km: '', fuel: '' });
      hecho();
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ErrorApi && err.status === 409) refrescar();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="Registrar salida" abierto={abierto} cerrar={cerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
          <b className="text-slate-900">{tituloCarro(carro)}</b> sale de <b className="text-slate-900">{carro.agency_name ?? '—'}</b>. Quedará «en camino»
          hasta que{' '}
          {lugarDestino?.kind === 'taller' || lugarDestino?.kind === 'otro'
            ? 'quien lo lleve confirme que lo dejó (en un taller externo no hay personal del grupo).'
            : 'alguien del lugar que lo recibe confirme que llegó.'}
        </p>
        <Campo etiqueta="¿A dónde va?">
          <select className="entrada" required value={destino} onChange={(e) => setDestino(e.target.value)}>
            <option value="" disabled>
              Elegir agencia o taller…
            </option>
            <OpcionesUbicacion lista={agencias} excluir={carro.agency_id} />
          </select>
        </Campo>
        {noMarca && (
          <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600 ring-1 ring-slate-200">
            <b className="text-slate-900">Va de visita, sin traspaso.</b> {lugarDestino?.name} vende {lugarDestino?.brand}: un {carro.brand} nuevo sigue siendo de{' '}
            {carro.home_agency_name ?? 'su agencia'}.
          </p>
        )}
        {puedeTraspaso && (
          <label className="flex items-start gap-3 rounded-xl bg-violet-50 p-3 text-sm text-slate-800 ring-1 ring-violet-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-violet-700" checked={traspaso} onChange={(e) => setTraspaso(e.target.checked)} />
            <span>
              <b>Traspaso:</b> se queda en {lugarDestino?.name} y pasa a ser de esa agencia.
              <span className="block text-xs text-slate-500">
                Déjalo sin marcar si solo va de visita (prueba de manejo, exhibición): seguirá siendo de {carro.home_agency_name ?? 'su agencia'}.
              </span>
            </span>
          </label>
        )}
        {estadoSugerido && (
          <label className="flex items-start gap-3 rounded-xl bg-orange-50 p-3 text-sm text-slate-800 ring-1 ring-orange-200">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-orange-600" checked={cambiarEstado} onChange={(e) => setCambiarEstado(e.target.checked)} />
            <span>
              {estadoSugerido === 'taller' ? (
                <>
                  Marcarlo como <b>«En taller»</b> (va a {lugarDestino?.name})
                </>
              ) : (
                <>
                  Regresa del taller: marcarlo como <b>«Disponible»</b>
                </>
              )}
            </span>
          </label>
        )}
        <Campo etiqueta="¿Quién se lo lleva?" ayuda="Una persona solo puede llevar un carro a la vez. Si van varios en grúa, elige «Otra persona» y escribe «Grúa».">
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
            <option value="otro">Otra persona o grúa (escribir)</option>
          </select>
        </Campo>
        {chofer === 'otro' && (
          <Campo etiqueta="Nombre de quien se lo lleva">
            <input className="entrada" required value={otro} onChange={(e) => setOtro(e.target.value)} placeholder="Ej. Grúa de traslados" />
          </Campo>
        )}
        <Medidor {...medida} poner={setMedida} />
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

function ModalAviso({ carro, abierto, cerrar, hecho }: { carro: TCarro; abierto: boolean; cerrar: () => void; hecho: () => void }) {
  const agencias = useAgencias().filter((a) => carro.transito || a.id !== carro.agency_id);
  const [agencia, setAgencia] = useState('');
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const lugar = agencias.find((a) => a.id === agencia)?.name;
      await enviarOGuardar(
        `/carros/${carro.id}/reportes`,
        { agency_id: agencia === 'no-esta' ? null : agencia, notes: notas },
        { titulo: `Aviso: el ${tituloCarro(carro)} ${lugar ? `está en ${lugar}` : 'no está donde dice la app'}`, carro_id: carro.id },
      );
      setAgencia('');
      setNotas('');
      hecho();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const dice = carro.transito ? `va en camino a ${carro.transito.to_agency_name}` : `está en ${carro.agency_name ?? 'su agencia'}`;
  return (
    <Modal titulo="Avisar ubicación distinta" abierto={abierto} cerrar={cerrar}>
      <form onSubmit={enviar} className="space-y-4">
        <p className="rounded-xl bg-orange-50 p-3 text-sm text-slate-700">
          La app dice que <b>{dice}</b>. Tu aviso <b>no cambia la ubicación</b>: le aparece a todos como «ubicación en duda» hasta que un encargado lo revise. Así nadie
          sobrescribe lo que registró otra persona.
        </p>
        <Campo etiqueta="¿Dónde lo viste?">
          <select className="entrada" required value={agencia} onChange={(e) => setAgencia(e.target.value)}>
            <option value="" disabled>
              Elegir…
            </option>
            {agencias.map((a) => (
              <option key={a.id} value={a.id}>
                En {a.name}
              </option>
            ))}
            <option value="no-esta">No sé dónde está: no está donde dice la app</option>
          </select>
        </Campo>
        <Campo etiqueta={agencia === 'no-esta' ? 'Cuéntanos qué pasó' : 'Nota (opcional)'}>
          <input className="entrada" required={agencia === 'no-esta'} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej. Está en el patio trasero" />
        </Campo>
        {error && <MensajeError texto={error} />}
        <button className="btn w-full bg-orange-600 py-3 text-white hover:bg-orange-700" disabled={enviando || !agencia}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />} Enviar aviso
        </button>
      </form>
    </Modal>
  );
}

function ModalConfirmar(props: {
  abierto: boolean;
  cerrar: () => void;
  hecho: (conDano?: boolean) => void;
  refrescar?: () => void;
  /** Pide kilometraje y gasolina */
  conMedidor?: boolean;
  /** Ofrece anotar un golpe al terminar */
  conDano?: boolean;
  titulo: string;
  texto: string;
  boton: string;
  ruta: string;
  cuerpo?: Record<string, unknown>;
  metodo?: string;
  peligro?: boolean;
  conNota?: boolean;
  /** Pide un motivo obligatorio (se manda como `motivo`) */
  conMotivo?: string;
  /** Si no hay señal, se guarda en el teléfono y se envía después */
  guardarSinSenal?: { titulo: string; carro_id: string };
}) {
  const [enviando, setEnviando] = useState(false);
  const [nota, setNota] = useState('');
  const [medida, setMedida] = useState({ km: '', fuel: '' });
  const [dano, setDano] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirmar() {
    setEnviando(true);
    setError(null);
    try {
      if (props.conMotivo && !nota.trim()) {
        setError('Escribe el motivo.');
        setEnviando(false);
        return;
      }
      const cuerpo = { ...props.cuerpo, ...(props.conMotivo ? { motivo: nota } : props.conNota ? { notes: nota } : {}), ...(props.conMedidor ? medida : {}) };
      if (props.guardarSinSenal && (props.metodo ?? 'POST') === 'POST') await enviarOGuardar(props.ruta, cuerpo, props.guardarSinSenal);
      else await api(props.ruta, { method: props.metodo ?? 'POST', body: cuerpo });
      setNota('');
      setMedida({ km: '', fuel: '' });
      setDano(false);
      props.hecho(dano);
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ErrorApi && e.status === 409) props.refrescar?.();
    } finally {
      setEnviando(false);
    }
  }
  return (
    <Modal titulo={props.titulo} abierto={props.abierto} cerrar={props.cerrar}>
      <p className="text-sm text-slate-600">{props.texto}</p>
      {props.conMedidor && (
        <div className="mt-4">
          <Medidor {...medida} poner={setMedida} />
        </div>
      )}
      {props.conDano && (
        <label className="mt-4 flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-slate-800 ring-1 ring-amber-200">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-amber-600" checked={dano} onChange={(e) => setDano(e.target.checked)} />
          <span>
            <b>Trae un golpe o daño nuevo.</b> Al confirmar, lo anotas con foto.
          </span>
        </label>
      )}
      {(props.conNota || props.conMotivo) && (
        <div className="mt-4">
          <Campo etiqueta={props.conMotivo ?? 'Nota (opcional)'}>
            <input
              className="entrada"
              value={nota}
              required={!!props.conMotivo}
              onChange={(e) => setNota(e.target.value)}
              placeholder={props.conMotivo ? 'Ej. Se capturó dos veces, se regresó al cliente…' : 'Ej. Llegó sin detalles'}
            />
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

const FECHA_CORTA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' });

/** Compartir el carro con un cliente o un compañero: WhatsApp, el menú de compartir del teléfono o copiar el texto. */
function BotonCompartir({ carro: c }: { carro: TCarro }) {
  const [abierto, setAbierto] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price;
  const lineas = [
    `${tituloCarro(c)}${c.version ? ` ${c.version}` : ''} (${c.condition === 'nuevo' ? 'nuevo' : 'seminuevo'})`,
    [c.color, c.mileage !== null && c.condition === 'seminuevo' ? `${numero(c.mileage)} km` : null, c.transmission].filter(Boolean).join(' · '),
    c.price !== null ? (oferta ? `Precio: ${precio(c.sale_price)} (antes ${precio(c.price)})` : `Precio: ${precio(c.price)}`) : null,
    c.promo_text ? `Promoción: ${c.promo_text}` : null,
    c.agency_name && !c.transito ? `Está en ${c.agency_kind === 'agencia' ? 'la agencia ' : ''}${c.agency_name}` : null,
    // La misma página que abre el QR
    fichaDesdeCarro(c) ? enlaceAuto(c.id, fichaDesdeCarro(c)) : null,
  ].filter(Boolean);
  const textoCompartir = lineas.join('\n');

  async function compartir() {
    if (navigator.share) {
      try {
        await navigator.share({ title: tituloCarro(c), text: textoCompartir });
        return;
      } catch {
        /* canceló o no se pudo: se muestran las opciones */
      }
    }
    setAbierto(true);
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(textoCompartir);
      setCopiado(true);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <>
      <button className="btn-secundario px-3" onClick={compartir} aria-label="Compartir">
        <Share2 className="size-4" />
        <span className="hidden sm:inline">Compartir</span>
      </button>
      <Modal titulo="Compartir este carro" abierto={abierto} cerrar={() => setAbierto(false)}>
        <pre className="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-wrap text-slate-800 ring-1 ring-slate-200">{textoCompartir}</pre>
        {!fichaDesdeCarro(c) && <p className="mt-2 text-xs text-slate-500">Su ficha del QR no se muestra ahora, así que el texto va sin enlace.</p>}
        <div className="mt-4 flex gap-2">
          <a className="btn-primario flex-1 bg-[#25D366] hover:bg-[#1ebe5b]" href={`https://wa.me/?text=${encodeURIComponent(textoCompartir)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" /> WhatsApp
          </a>
          <button className="btn-secundario flex-1" onClick={copiar}>
            <Copy className="size-4" /> {copiado ? '¡Copiado!' : 'Copiar texto'}
          </button>
        </div>
      </Modal>
    </>
  );
}
