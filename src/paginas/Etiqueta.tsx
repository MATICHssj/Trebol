import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { Logo } from '../componentes/Marca';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { descargasDisponibles, guardarArchivo } from '../descargar';
import { DEMO } from '../modo';
import { enlaceAuto, fichaDesdeCarro } from '../publico/enlaces';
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
  // La app de Android no puede imprimir: ahí se guarda el código para mandarlo a una computadora
  const enApk = 'Capacitor' in window;
  useEffect(() => {
    descargasDisponibles().then(setPuedeGuardar);
  }, []);
  return (
    <div className="no-imprimir mb-4 flex flex-wrap items-center gap-2">
      {!enApk && (
        <button className="btn-primario" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </button>
      )}
      {puedeGuardar && (
        <button
          className={enApk ? 'btn-primario' : 'btn-secundario'}
          onClick={() => guardarArchivo(nombre, new Blob([svg], { type: 'image/svg+xml' })).catch((e) => setAviso(e.message))}
        >
          <Download className="size-4" /> Guardar código QR
        </button>
      )}
      {enApk && <p className="text-sm text-slate-500">Para imprimir la etiqueta completa, ábrela en una computadora.</p>}
      {aviso && <p className="text-sm text-red-700">{aviso}</p>}
    </div>
  );
}

export function Etiqueta() {
  const { id } = useParams();
  const { datos: c, error } = useDatos(() => api<CarroDetalle>(`/carros/${id}`), [id]);
  const [modo, setModo] = useState<'cliente' | 'interna'>('cliente');
  // Parabrisas: en la demo el código lleva los datos que se van a ver. Llavero: solo el enlace (código más sencillo).
  const ficha = c ? fichaDesdeCarro(c) : null;
  const svg = useQR(c ? (modo === 'cliente' ? enlaceAuto(c.id, ficha) : enlaceAuto(c.id)) : null);

  if (error) return <MensajeError texto={error} />;
  if (!c) return <Cargando />;
  const ubicacion = c.transito ? c.transito.to_agency_kind : c.agency_kind;
  const motivoOculto = !c.published
    ? 'tiene oculta su información'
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
        subtitulo="Un visitante lo escanea con la cámara de su celular y ve la información de este auto, nada más. Al personal, desde «Escanear» en la app, le abre la ficha interna."
        atras
      />
      <div className="no-imprimir mb-3 grid max-w-md grid-cols-2 rounded-2xl bg-slate-200/70 p-1">
        {(
          [
            ['cliente', 'Parabrisas'],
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
            <div className="flex items-center justify-center bg-marca-900 px-4 py-3">
              <Logo claro chico />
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
                  <div className={`text-3xl font-extrabold ${oferta ? 'text-exito-700' : 'text-slate-900'}`}>{precio(oferta ? c.sale_price : c.price)}</div>
                </div>
              )}
              {c.promo_text && <div className="mt-2 rounded-xl bg-exito-50 px-3 py-1.5 text-sm font-bold text-exito-800">{c.promo_text}</div>}
              <div className="mx-auto mt-4 w-[180px] print:w-[5cm]" dangerouslySetInnerHTML={{ __html: svg }} />
              <div className="mt-2 text-sm font-semibold text-slate-700">Escanéame con tu celular para ver sus datos</div>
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
          Este carro {motivoOculto}: quien escanee el código verá «Este auto ya no está disponible».
          {!c.published && ' Muéstralo desde su ficha, en «Al escanear el QR».'}
        </p>
      )}
      {modo === 'cliente' && !motivoOculto && DEMO && (
        <p className="no-imprimir mx-auto mt-4 max-w-md rounded-xl bg-marca-50 p-3 text-center text-sm text-marca-900">
          Demostración: escanéalo con cualquier celular con internet y abre la página de este auto. En la versión real el precio se actualiza solo, sin volver a imprimir la etiqueta.
        </p>
      )}
      {modo === 'cliente' && (
        <p className="no-imprimir mx-auto mt-3 max-w-md text-center text-sm font-semibold text-marca-700">
          <Link to={`/ficha/${c.id}`} className="underline">
            Ver la página que abre
          </Link>
        </p>
      )}
    </div>
  );
}
