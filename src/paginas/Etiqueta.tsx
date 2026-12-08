import { Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { descargasDisponibles, guardarArchivo } from '../descargar';
import { DEMO } from '../modo';
import { useParams } from 'react-router';
import type { CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { tituloCarro, useDatos } from '../util';

export function enlaceQR(id: string) {
  // En la demostración no hay dirección propia: el QR lleva una de ejemplo que el escáner reconoce igual.
  return DEMO ? `https://trebol.app/c/${id}` : `${window.location.origin}/c/${id}`;
}

export function Etiqueta() {
  const { id } = useParams();
  const { datos: c, error } = useDatos(() => api<CarroDetalle>(`/carros/${id}`), [id]);
  const [svg, setSvg] = useState('');
  const [puedeGuardar, setPuedeGuardar] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (DEMO) descargasDisponibles().then(setPuedeGuardar);
  }, []);

  useEffect(() => {
    if (!id) return;
    QRCode.toString(enlaceQR(id), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }).then(setSvg);
  }, [id]);

  if (error) return <MensajeError texto={error} />;
  if (!c) return <Cargando />;

  return (
    <div>
      <Encabezado
        titulo="Etiqueta con código QR"
        subtitulo="Imprímela y pégala en el llavero o en el parabrisas. Al escanearla se abre la ficha del carro."
        atras
      />
      <div className="no-imprimir mb-4 flex flex-wrap items-center gap-2">
        {!DEMO && (
          <button className="btn-primario" onClick={() => window.print()}>
            <Printer className="size-4" /> Imprimir
          </button>
        )}
        {DEMO && puedeGuardar && (
          <button
            className="btn-primario"
            onClick={() =>
              guardarArchivo(`etiqueta-${c.stock_number ?? c.id}.svg`, new Blob([svg], { type: 'image/svg+xml' })).catch((e) => setAviso(e.message))
            }
          >
            <Download className="size-4" /> Guardar código QR
          </button>
        )}
        {DEMO && <p className="text-sm text-slate-500">En la app publicada este botón imprime la etiqueta.</p>}
        {aviso && <p className="text-sm text-red-700">{aviso}</p>}
      </div>

      <div className="flex justify-center print:block">
        <div className="w-[300px] rounded-2xl border-2 border-dashed border-slate-300 bg-white p-5 text-center print:w-[7cm] print:border-solid print:p-3">
          <div className="mx-auto w-[220px] print:w-[5.5cm]" dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="mt-3 text-lg leading-tight font-extrabold text-slate-900">{tituloCarro(c)}</div>
          <div className="mt-1 text-sm text-slate-600">{[c.version, c.color].filter(Boolean).join(' · ')}</div>
          <div className="mt-2 flex flex-wrap justify-center gap-x-3 font-mono text-xs text-slate-700">
            {c.stock_number && <span>INV {c.stock_number}</span>}
            {c.plates && <span>{c.plates}</span>}
            {c.vin && <span>VIN …{c.vin.slice(-8)}</span>}
          </div>
          <div className="mt-2 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">Grupo Trébol · Inventario</div>
        </div>
      </div>
    </div>
  );
}
