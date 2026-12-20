import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { Agencia, CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { Emblema, Logo } from '../componentes/Marca';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { descargasDisponibles, guardarArchivo } from '../descargar';
import { DEMO, WEB } from '../modo';
import { enlaceAuto, enlacePublico, FICHA_EN_ENLACE, fichaDesdeCarro } from '../publico/enlaces';
import { precio, tituloCarro, useDatos } from '../util';
import { GRUPO } from '../grupo';


function useQR(texto: string | null) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (texto) QRCode.toString(texto, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setSvg);
  }, [texto]);
  return svg;
}

function BotonesImprimir({ svg, nombre }: { svg: string; nombre: string }) {
  const [puedeGuardar, setPuedeGuardar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // La demo dentro de Claude no puede imprimir; la versión web beta sí
  const artefacto = DEMO && !WEB;
  useEffect(() => {
    descargasDisponibles().then(setPuedeGuardar);
  }, []);
  return (
    <div className="no-imprimir mb-4 flex flex-wrap items-center gap-2">
      {!artefacto && (
        <button className="btn-primario" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </button>
      )}
      {puedeGuardar && (
        <button
          className={artefacto ? 'btn-primario' : 'btn-secundario'}
          onClick={() => guardarArchivo(nombre, new Blob([svg], { type: 'image/svg+xml' })).catch((e) => setAviso(e.message))}
        >
          <Download className="size-4" /> Guardar código QR
        </button>
      )}
      {artefacto && <p className="text-sm text-slate-500">En la app publicada este botón imprime.</p>}
      {aviso && <p className="text-sm text-red-700">{aviso}</p>}
    </div>
  );
}

export function Etiqueta() {
  const { id } = useParams();
  const { datos: c, error } = useDatos(() => api<CarroDetalle>(`/carros/${id}`), [id]);
  const [modo, setModo] = useState<'cliente' | 'interna'>('cliente');
  // Parabrisas: en la beta el código lleva los datos que ve el cliente. Llavero: solo el enlace (código más sencillo).
  const ficha = c ? fichaDesdeCarro(c) : null;
  const svg = useQR(c ? (modo === 'cliente' ? enlaceAuto(c.id, ficha) : enlaceAuto(c.id)) : null);

  if (error) return <MensajeError texto={error} />;
  if (!c) return <Cargando />;
  const ubicacion = c.transito ? c.transito.to_agency_kind : c.agency_kind;
  const motivoOculto = !c.published
    ? 'está oculto del catálogo'
    : c.status !== 'disponible'
      ? `está «${c.status === 'apartado' ? 'Apartado' : c.status === 'vendido' ? 'Vendido' : 'En taller'}»`
      : ubicacion !== 'agencia' && ubicacion !== 'bodega'
        ? 'no está en una agencia'
        : null;
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price;

  return (
    <div>
      <Encabezado
        titulo="Etiqueta con código QR"
        subtitulo={`Cualquiera lo escanea con la cámara del celular: al cliente le abre la página del auto en ${GRUPO.clientes}. Desde «Escanear» en la app, al equipo le abre la ficha interna.`}
        atras
      />
      <div className="no-imprimir mb-3 grid max-w-md grid-cols-2 rounded-2xl bg-slate-200/70 p-1">
        {(
          [
            ['cliente', 'Parabrisas (clientes)'],
            ['interna', 'Llavero (interna)'],
          ] as const
        ).map(([v, n]) => (
          <button
            key={v}
            onClick={() => setModo(v)}
            className={`h-10 rounded-xl text-sm font-semibold ${modo === v ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600'}`}
          >
            {n}
          </button>
        ))}
      </div>
      <BotonesImprimir svg={svg} nombre={`etiqueta-${c.stock_number ?? c.id}.svg`} />

      <div className="flex justify-center print:block">
        {modo === 'cliente' ? (
          <div className="w-[340px] overflow-hidden rounded-3xl bg-white text-center shadow-lg ring-1 ring-slate-200 print:w-[10cm] print:shadow-none">
            <div className="flex items-center justify-center bg-noche px-4 py-3">
              <Logo claro chico nombre={GRUPO.clientes} lema={GRUPO.lemaClientes} />
            </div>
            <div className="p-5">
              <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${c.condition === 'nuevo' ? 'bg-marca-700 text-white' : 'bg-slate-800 text-white'}`}>
                {c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo'}
              </span>
              <div className="mt-2 text-2xl leading-tight font-extrabold text-slate-900">{tituloCarro(c)}</div>
              {c.version && <div className="text-slate-600">{c.version}</div>}
              {c.price !== null && (
                <div className="mt-3">
                  {oferta && <div className="text-slate-400 line-through">{precio(c.price)}</div>}
                  <div className={`text-3xl font-extrabold ${oferta ? 'text-trebol-700' : 'text-slate-900'}`}>{precio(oferta ? c.sale_price : c.price)}</div>
                </div>
              )}
              {c.promo_text && <div className="mt-2 rounded-xl bg-trebol-50 px-3 py-1.5 text-sm font-bold text-trebol-800">{c.promo_text}</div>}
              <div className="mx-auto mt-4 w-[180px] print:w-[5cm]" dangerouslySetInnerHTML={{ __html: svg }} />
              <div className="mt-2 text-sm font-semibold text-slate-700">Escanéame con tu celular: precio, detalles y dónde verlo</div>
              {c.stock_number && <div className="mt-1 font-mono text-xs text-slate-500">Ref. {c.stock_number}</div>}
            </div>
          </div>
        ) : (
          <div className="w-[300px] rounded-2xl border-2 border-dashed border-slate-300 bg-white p-5 text-center print:w-[7cm] print:border-solid print:p-3">
            <div className="mx-auto w-[220px] print:w-[5.5cm]" dangerouslySetInnerHTML={{ __html: svg }} />
            <div className="mt-3 text-lg leading-tight font-extrabold text-slate-900">{tituloCarro(c)}</div>
            <div className="mt-1 text-sm text-slate-600">{[c.version, c.color].filter(Boolean).join(' · ')}</div>
            <div className="mt-2 flex flex-wrap justify-center gap-x-3 font-mono text-xs text-slate-700">
              {c.stock_number && <span>INV {c.stock_number}</span>}
              {c.plates && <span>{c.plates}</span>}
              {c.vin && <span>VIN …{c.vin.slice(-8)}</span>}
            </div>
            <div className="mt-2 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">{GRUPO.nombre} · Inventario</div>
          </div>
        )}
      </div>
      {modo === 'cliente' && motivoOculto && (
        <p className="no-imprimir mx-auto mt-4 max-w-md rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-900">
          Este carro {motivoOculto}: si un cliente escanea el código verá «Este auto ya no está disponible».
          {!c.published && ' Publícalo desde su ficha, en «Para clientes».'}
        </p>
      )}
      {modo === 'cliente' && !motivoOculto && FICHA_EN_ENLACE && (
        <p className="no-imprimir mx-auto mt-4 max-w-md rounded-xl bg-marca-50 p-3 text-center text-sm text-marca-900">
          Versión beta: el código guarda el precio y la promoción de hoy para que funcione en cualquier celular. Si los cambias, vuelve a imprimir la etiqueta.
        </p>
      )}
      {modo === 'cliente' && (
        <p className="no-imprimir mx-auto mt-2 max-w-md text-center text-xs break-all text-slate-400">
          <a href={enlaceAuto(c.id, ficha)} target="_blank" rel="noreferrer" className="underline">
            Abrir la página que verá el cliente
          </a>
        </p>
      )}
    </div>
  );
}

/** Cartel para la sala de exhibición con el QR del catálogo completo. */
export function CartelCatalogo() {
  const { datos: ubicaciones } = useDatos(() => api<Agencia[]>('/agencias'), []);
  const agencias = (ubicaciones ?? []).filter((u) => u.kind === 'agencia' && u.active);
  const [agencia, setAgencia] = useState('');
  const elegida = agencias.find((a) => a.id === agencia);
  const enlace = enlacePublico(elegida ? `/catalogo?agencia=${encodeURIComponent(elegida.id)}#autos` : '/catalogo');
  const svg = useQR(enlace);
  return (
    <div>
      <Encabezado titulo="Cartel del catálogo" subtitulo="Imprímelo y ponlo en la sala de exhibición: los clientes escanean y ven los autos disponibles." atras />
      <label className="no-imprimir mb-3 block max-w-md">
        <span className="mb-1 block text-sm font-medium text-slate-700">¿Qué autos abre el código?</span>
        <select className="entrada" value={agencia} onChange={(e) => setAgencia(e.target.value)}>
          <option value="">Todo el catálogo (todas las agencias)</option>
          {agencias.map((a) => (
            <option key={a.id} value={a.id}>
              Solo los de {a.name}
            </option>
          ))}
        </select>
      </label>
      <BotonesImprimir svg={svg} nombre={`qr-catalogo-${elegida ? elegida.name.toLowerCase().replace(/\s+/g, '-') : 'trebol'}.svg`} />
      <div className="flex justify-center print:block">
        <div className="relative w-[360px] overflow-hidden rounded-3xl bg-noche p-6 text-center text-white shadow-xl print:w-[18cm] print:shadow-none">
          <svg viewBox="-50 -50 100 100" className="pointer-events-none absolute -top-10 -right-10 size-48 opacity-10" aria-hidden>
            <Emblema color="#fff" />
          </svg>
          <div className="relative flex justify-center">
            <Logo claro nombre={GRUPO.clientes} lema={GRUPO.lemaClientes} />
          </div>
          <h2 className="relative mt-5 text-3xl leading-tight font-extrabold">{elegida ? `Conoce los autos de ${elegida.name}` : 'Conoce todos nuestros autos'}</h2>
          <p className="relative mt-1 text-white/80">Nuevos y seminuevos, con precio y promociones</p>
          <div className="relative mx-auto mt-5 w-[220px] rounded-2xl bg-white p-3 print:w-[9cm]" dangerouslySetInnerHTML={{ __html: svg }} />
          <p className="relative mt-4 text-lg font-bold">Escanea con la cámara de tu celular</p>
        </div>
      </div>
    </div>
  );
}
