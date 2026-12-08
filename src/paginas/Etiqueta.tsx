import { Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { Cargando, Encabezado, MensajeError } from '../componentes/ui';
import { tituloCarro, useDatos } from '../util';

export function enlaceQR(id: string) {
  return `${window.location.origin}/c/${id}`;
}

export function Etiqueta() {
  const { id } = useParams();
  const { datos: c, error } = useDatos(() => api<CarroDetalle>(`/carros/${id}`), [id]);
  const [svg, setSvg] = useState('');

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
      <div className="no-imprimir mb-4 flex gap-2">
        <button className="btn-primario" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </button>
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
          <div className="mt-2 text-[10px] font-semibold tracking-widest text-slate-400 uppercase">Trébol · Inventario</div>
        </div>
      </div>
    </div>
  );
}
