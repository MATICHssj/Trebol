import { Banknote, LoaderCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { calcularCredito, type AjustesCredito } from '../../shared/operacion';
import type { CarroDetalle } from '../../shared/tipos';
import { api } from '../api';
import { diaMx, useEnviar } from '../apoyo';
import { Campo, Cargando, Encabezado, FotoCarro, MensajeError } from '../componentes/ui';
import { useSesion } from '../sesion';
import { precio, tituloCarro, useDatos } from '../util';

const soloNumero = (s: string) => Number(s.replace(/[^\d.]/g, '')) || 0;

/** Armar una cotización: precio, enganche y plazo, con la mensualidad al momento. */
export function Cotizar() {
  const { id } = useParams();
  const navegar = useNavigate();
  const { puede } = useSesion();
  const { datos: c, error } = useDatos(() => api<CarroDetalle>(`/carros/${id}`), [id]);
  const { datos: a, error: errorAjustes } = useDatos(() => api<AjustesCredito>('/cotizaciones/ajustes'), []);
  const { enviando, error: errorEnviar, enviar } = useEnviar();
  const [f, setF] = useState({ cliente: '', tel: '', precio: '', pct: 20, enganche: '', plazo: 0 });
  const listo = !!c && !!a;
  useEffect(() => {
    if (!c || !a) return;
    const oferta = c.sale_price !== null && c.price !== null && c.sale_price < c.price && (!c.promo_until || c.promo_until >= diaMx());
    const p = (oferta ? c.sale_price : c.price) ?? 0;
    const pct = Math.max(a.enganche, 20);
    const plazo = a.plazos.includes(48) ? 48 : a.plazos[a.plazos.length - 1];
    setF({ cliente: c.reserved_for ?? '', tel: '', precio: p ? String(p) : '', pct, enganche: String(Math.ceil((p * pct) / 100)), plazo });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo]);

  if (error || errorAjustes) return <><Encabezado titulo="Cotizar" atras /><MensajeError texto={(error ?? errorAjustes)!} /></>;
  if (!c || !a) return <Cargando />;
  const otroPrecio = puede('catalogo.gestionar') || puede('carros.editar');
  const p = soloNumero(f.precio);
  const enganche = soloNumero(f.enganche);
  const r = calcularCredito({ precio: p, enganche, plazo: f.plazo, tasa: a.tasa, comision: a.comision });
  const minimo = Math.ceil((p * a.enganche) / 100);
  const poco = f.plazo > 0 && enganche < minimo;
  const ponerPct = (pct: number) => setF({ ...f, pct, enganche: String(Math.ceil((p * pct) / 100)) });

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        await enviar(async () => {
          const q = await api<{ id: string }>('/cotizaciones', { body: { car_id: c.id, client_name: f.cliente, client_phone: f.tel, price: p, down: enganche, months: f.plazo } });
          navegar(`/cotizaciones/${q.id}`, { replace: true });
        });
      }}
    >
      <Encabezado titulo="Cotizar" subtitulo="Mueve el enganche y el plazo con el cliente enfrente. Al final sale una hoja para mandarla por WhatsApp o imprimirla." atras />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <section className="tarjeta flex items-center gap-3 p-3">
            <FotoCarro fotoId={c.cover_photo_id} color={c.color} className="h-16 w-24 shrink-0 rounded-xl" />
            <div className="min-w-0">
              <b className="block truncate text-slate-900">{tituloCarro(c)}</b>
              <span className="block truncate text-sm text-slate-500">{[c.version, c.color, c.stock_number].filter(Boolean).join(' · ')}</span>
            </div>
          </section>
          <section className="tarjeta grid gap-3 p-4 sm:grid-cols-2">
            <Campo etiqueta="Cliente *">
              <input className="entrada" required value={f.cliente} onChange={(e) => setF({ ...f, cliente: e.target.value })} maxLength={120} />
            </Campo>
            <Campo etiqueta="Su teléfono" ayuda="Para mandársela por WhatsApp.">
              <input className="entrada" type="tel" inputMode="tel" value={f.tel} onChange={(e) => setF({ ...f, tel: e.target.value })} maxLength={30} />
            </Campo>
          </section>
          <section className="tarjeta space-y-4 p-4">
            {otroPrecio ? (
              <Campo etiqueta="Precio">
                <input
                  className="entrada text-lg font-bold"
                  inputMode="numeric"
                  required
                  value={f.precio}
                  onChange={(e) => setF({ ...f, precio: e.target.value, enganche: String(Math.ceil((soloNumero(e.target.value) * f.pct) / 100)) })}
                />
              </Campo>
            ) : (
              <div>
                <span className="etiqueta">Precio</span>
                <div className="text-2xl font-extrabold text-slate-900">{p ? precio(p) : 'Sin precio'}</div>
                {!p && <p className="text-sm text-slate-600">Pídele a tu gerente que le ponga precio para poder cotizarlo.</p>}
              </div>
            )}
            <div>
              <span className="etiqueta">¿Cómo lo va a pagar?</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Plazo">
                {[0, ...a.plazos].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={f.plazo === n}
                    onClick={() => setF({ ...f, plazo: n })}
                    className={`h-11 rounded-xl px-3.5 text-sm font-semibold ring-1 ring-inset ${f.plazo === n ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}
                  >
                    {n ? `${n} meses` : 'De contado'}
                  </button>
                ))}
              </div>
            </div>
            {f.plazo > 0 && (
              <div>
                <label className="etiqueta" htmlFor="enganche">
                  Enganche: {p ? Math.round((enganche / p) * 100) : 0}%
                </label>
                <input
                  type="range"
                  className="mb-2 h-8 w-full accent-marca-700"
                  min={a.enganche}
                  max={90}
                  step={5}
                  value={Math.min(90, Math.max(a.enganche, f.pct))}
                  onChange={(e) => ponerPct(Number(e.target.value))}
                  aria-label="Porcentaje de enganche"
                />
                <input
                  id="enganche"
                  className="entrada"
                  inputMode="numeric"
                  value={f.enganche}
                  onChange={(e) => setF({ ...f, enganche: e.target.value, pct: p ? Math.round((soloNumero(e.target.value) / p) * 100) : f.pct })}
                />
                {poco && (
                  <p className="mt-1 text-sm font-medium text-red-700">
                    El mínimo es {a.enganche}%: {precio(minimo)}.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <section className="rounded-2xl bg-marca-900 p-5 text-white">
            <div className="text-sm font-medium text-white/75">{f.plazo ? 'Mensualidad' : 'Total de contado'}</div>
            <div className="text-4xl font-extrabold tabular-nums" aria-live="polite">
              {precio(f.plazo ? r.mensualidad : p)}
            </div>
            {f.plazo > 0 && (
              <dl className="mt-4 space-y-1.5 text-sm">
                {(
                  [
                    ['Enganche', r.enganche],
                    ['Comisión por apertura, con IVA', r.apertura],
                    ['Pago inicial', r.inicial],
                    ['Se financia', r.financiado],
                    ['Total a pagar', r.total],
                  ] as const
                ).map(([n, v]) => (
                  <div key={n} className={`flex justify-between gap-3 ${n === 'Pago inicial' ? 'border-t border-white/20 pt-1.5 font-bold' : 'text-white/85'}`}>
                    <dt>{n}</dt>
                    <dd className="tabular-nums">{precio(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-3 text-xs text-white/65">{f.plazo ? `Tasa de ${a.tasa}% anual más IVA. Informativa, sujeta a aprobación de crédito. No incluye seguro.` : 'No incluye seguro, placas ni tenencia.'}</p>
          </section>
          {errorEnviar && (
            <div className="mt-3">
              <MensajeError texto={errorEnviar} />
            </div>
          )}
          <button className="btn-primario mt-3 w-full py-3" disabled={enviando || !p || poco}>
            {enviando ? <LoaderCircle className="size-4 animate-spin" /> : <Banknote className="size-4" />} Hacer la cotización
          </button>
        </aside>
      </div>
    </form>
  );
}
