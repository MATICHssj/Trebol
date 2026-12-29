import { Calculator, CarFront, Download, MessageCircle, Printer, Settings2, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { administraPersonal } from '../../shared/roles';
import type { AjustesCredito } from '../../shared/operacion';
import type { Cotizacion } from '../../shared/tipos';
import { api } from '../api';
import { diaCorto, diaMx, enlaceWhats, PieFormulario, useEnviar } from '../apoyo';
import { dibujarCotizacion } from '../carro/hojaCotizacion';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError, Modal, Vacio } from '../componentes/ui';
import { descargasDisponibles, guardarArchivo } from '../descargar';
import { GRUPO } from '../grupo';
import { useSesion } from '../sesion';
import { hace, precio, useDatos } from '../util';

const enApk = 'Capacitor' in window;

/** La hoja lista para mandar, imprimir o guardar. */
export function CotizacionHoja() {
  const { id } = useParams();
  const { datos: q, error } = useDatos(() => api<Cotizacion>(`/cotizaciones/${id}`), [id]);
  const [hoja, setHoja] = useState<{ url: string; archivo: File } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [puedeGuardar, setPuedeGuardar] = useState(false);
  useEffect(() => {
    descargasDisponibles().then(setPuedeGuardar);
  }, []);
  const lista = q?.id;
  useEffect(() => {
    if (!q) return;
    let url = '';
    let vivo = true;
    dibujarCotizacion(q)
      .then((b) => {
        if (!vivo) return;
        url = URL.createObjectURL(b);
        setHoja({ url, archivo: new File([b], `cotizacion-${q.client_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`, { type: 'image/png' }) });
      })
      .catch((e) => vivo && setAviso((e as Error).message));
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista]);

  if (error) return <><Encabezado titulo="Cotización" atras /><MensajeError texto={error} /></>;
  if (!q) return <Cargando />;
  const mensaje = [
    `Hola ${q.client_name.split(' ')[0]}, te comparto la cotización del ${q.car_label} de ${GRUPO.nombre}:`,
    `Precio: ${precio(q.price)}`,
    ...(q.months ? [`Enganche: ${precio(q.down)}`, `${q.months} mensualidades de ${precio(q.monthly)}`] : ['Pago de contado']),
    `Vigente hasta el ${diaCorto(q.valid_until)}.`,
  ].join('\n');
  const comparte = !!hoja && !!navigator.canShare?.({ files: [hoja.archivo] });
  const vencida = q.valid_until < diaMx();
  return (
    <div>
      <div className="no-imprimir">
        <Encabezado titulo={`Cotización de ${q.client_name}`} subtitulo={`${q.car_label} · la hizo ${q.seller_name ?? '—'} ${hace(q.created_at)}`} atras />
        {vencida && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">Venció el {diaCorto(q.valid_until)}. Haz una nueva antes de mandarla.</p>}
        <div className="mb-4 flex flex-wrap gap-2">
          {comparte && (
            <button className="btn-primario" onClick={() => navigator.share({ files: [hoja!.archivo], text: mensaje }).catch(() => {})}>
              <Share2 className="size-4" /> Compartir la hoja
            </button>
          )}
          <a className={comparte ? 'btn-secundario' : 'btn-primario'} href={enlaceWhats(q.client_phone, mensaje)} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-4" /> {q.client_phone ? 'Mandar por WhatsApp' : 'WhatsApp'}
          </a>
          {!enApk && (
            <button className="btn-secundario" onClick={() => window.print()} disabled={!hoja}>
              <Printer className="size-4" /> Imprimir
            </button>
          )}
          {puedeGuardar && (
            <button className="btn-secundario" disabled={!hoja} onClick={() => guardarArchivo(hoja!.archivo.name, hoja!.archivo).catch((e) => setAviso((e as Error).message))}>
              <Download className="size-4" /> Guardar imagen
            </button>
          )}
          <Link className="btn-secundario" to={`/carros/${q.car_id}`}>
            <CarFront className="size-4" /> Ver el auto
          </Link>
        </div>
        <p className="mb-3 text-sm text-slate-500">
          {comparte ? '«Compartir la hoja» manda la imagen. «WhatsApp» abre el chat del cliente con los números escritos.' : 'WhatsApp abre el chat con los números escritos. Para mandar también la hoja, guárdala y adjúntala.'}
        </p>
        {aviso && <MensajeError texto={aviso} />}
      </div>
      {hoja ? (
        <img src={hoja.url} alt={mensaje} className="mx-auto w-full max-w-xl rounded-2xl shadow-lg ring-1 ring-slate-200 print:max-w-none print:rounded-none print:shadow-none print:ring-0" />
      ) : (
        <Cargando texto="Preparando la hoja…" />
      )}
    </div>
  );
}

export function Cotizaciones() {
  const { yo } = useSesion();
  const [mias, setMias] = useState(yo?.role === 'vendedor');
  const [ajustes, setAjustes] = useState(false);
  const { datos, error, cargando, recargar } = useDatos(() => api<Cotizacion[]>(`/cotizaciones${mias ? '?de=mias' : ''}`), [mias]);
  const cond = useDatos(() => api<AjustesCredito & { puede_cambiar: boolean }>('/cotizaciones/ajustes'), []);
  const hoy = diaMx();
  return (
    <div>
      <Encabezado
        titulo="Cotizaciones"
        subtitulo="Para hacer una nueva, abre la ficha del auto y toca «Cotizar»."
        acciones={
          cond.datos?.puede_cambiar && (
            <button className="btn-secundario" onClick={() => setAjustes(true)}>
              <Settings2 className="size-4" /> Condiciones de crédito
            </button>
          )
        }
      />
      {yo && administraPersonal(yo) && <label className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-slate-700">
        <input type="checkbox" className="size-5 accent-marca-700" checked={mias} onChange={(e) => setMias(e.target.checked)} /> Solo las mías
      </label>}
      {error && <MensajeError texto={error} reintentar={() => recargar()} />}
      {cargando && !datos ? (
        <Cargando />
      ) : !datos?.length ? (
        <Vacio icono={<Calculator className="size-7" />} titulo="Todavía no hay cotizaciones" />
      ) : (
        <ul className="tarjeta divide-y divide-slate-100 overflow-hidden">
          {datos.map((q) => (
            <li key={q.id}>
              <Link to={`/cotizaciones/${q.id}`} className="flex items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                <FotoCarro fotoId={q.car_cover} color={q.car_color} className="h-12 w-16 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[15px] text-slate-900">{q.client_name}</b>
                  <span className="block truncate text-xs text-slate-500">
                    {q.car_label} · {q.seller_name} · {hace(q.created_at)}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <b className="block text-sm text-slate-900 tabular-nums">{q.months ? `${precio(q.monthly)} al mes` : precio(q.price)}</b>
                  <span className={`block text-xs ${q.valid_until < hoy ? 'text-slate-400' : 'text-slate-500'}`}>{q.valid_until < hoy ? 'Vencida' : q.months ? `${q.months} meses` : 'De contado'}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {cond.datos && (
        <ModalCondiciones
          abierto={ajustes}
          actual={cond.datos}
          cerrar={() => setAjustes(false)}
          hecho={() => {
            setAjustes(false);
            cond.recargar(true);
          }}
        />
      )}
    </div>
  );
}

const PLAZOS = [6, 12, 18, 24, 36, 48, 60, 72];

function ModalCondiciones({ abierto, actual, cerrar, hecho }: { abierto: boolean; actual: AjustesCredito; cerrar: () => void; hecho: () => void }) {
  const { enviando, error, enviar } = useEnviar();
  const [f, setF] = useState({ tasa: '', comision: '', enganche: '', vigencia: '', plazos: [] as number[] });
  useEffect(() => {
    if (abierto) setF({ tasa: String(actual.tasa), comision: String(actual.comision), enganche: String(actual.enganche), vigencia: String(actual.vigencia), plazos: actual.plazos });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);
  const campo = (k: 'tasa' | 'comision' | 'enganche' | 'vigencia', n: string) => (
    <Campo etiqueta={n}>
      <input className="entrada" required inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Campo>
  );
  return (
    <Modal titulo="Condiciones de crédito" abierto={abierto} cerrar={cerrar}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await enviar(() => api('/cotizaciones/ajustes', { method: 'PUT', body: f }))) hecho();
        }}
      >
        <p className="text-sm text-slate-600">Con esto calculan todos los asesores. Pon las condiciones de tu financiera; las cotizaciones ya hechas no cambian.</p>
        <div className="grid grid-cols-2 gap-3">
          {campo('tasa', 'Tasa anual, sin IVA (%)')}
          {campo('comision', 'Comisión por apertura (%)')}
          {campo('enganche', 'Enganche mínimo (%)')}
          {campo('vigencia', 'Días que vale')}
        </div>
        <div>
          <span className="etiqueta">Plazos que se ofrecen</span>
          <div className="flex flex-wrap gap-1.5">
            {PLAZOS.map((n) => {
              const si = f.plazos.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={si}
                  onClick={() => setF({ ...f, plazos: si ? f.plazos.filter((x) => x !== n) : [...f.plazos, n] })}
                  className={`h-10 rounded-xl px-3 text-sm font-semibold ring-1 ring-inset ${si ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300'}`}
                >
                  {n} meses
                </button>
              );
            })}
          </div>
        </div>
        <PieFormulario error={error} enviando={enviando} cancelar={cerrar} boton="Guardar" />
      </form>
    </Modal>
  );
}
