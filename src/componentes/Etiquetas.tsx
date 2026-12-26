import type { Carro } from '../../shared/tipos';
import { GRUPO } from '../grupo';
import { precio, tituloCarro } from '../util';
import { Logo } from './Marca';

/** Etiqueta del parabrisas: la escanea el visitante. */
export function EtiquetaParabrisas({ carro: c, svg }: { carro: Carro; svg: string }) {
  const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price;
  return (
    <div className="w-[340px] overflow-hidden rounded-3xl bg-white text-center shadow-lg ring-1 ring-slate-200 [print-color-adjust:exact] print:w-[10cm] print:shadow-none">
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
  );
}

/** Llavero: la escanea el personal para abrir la ficha interna. */
export function EtiquetaLlavero({ carro: c, svg }: { carro: Carro; svg: string }) {
  return (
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
  );
}
