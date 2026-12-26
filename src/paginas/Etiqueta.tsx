import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { EtiquetaLlavero, EtiquetaParabrisas } from '../componentes/Etiquetas';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { descargasDisponibles, guardarArchivo } from '../descargar';
import { DEMO } from '../modo';
import { enlaceAuto, fichaDesdeCarro } from '../publico/enlaces';
import { useDatos } from '../util';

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
        {modo === 'cliente' ? <EtiquetaParabrisas carro={c} svg={svg} /> : <EtiquetaLlavero carro={c} svg={svg} />}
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
