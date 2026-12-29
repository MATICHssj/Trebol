// Piezas que comparten las pantallas de operación: enviar formularios, fechas de México y contacto con clientes.
import { LoaderCircle, MessageCircle, Phone } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { MensajeError } from './componentes/ui';

/** Envía algo al servidor con su estado de «enviando» y su error. Devuelve true si se guardó. */
export function useEnviar() {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function enviar(f: () => Promise<unknown>): Promise<boolean> {
    setEnviando(true);
    setError(null);
    try {
      await f();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setEnviando(false);
    }
  }
  return { enviando, error, setError, enviar };
}

/** Error y botones de un formulario dentro de un Modal. */
export function PieFormulario({ error, enviando, boton, cancelar, desactivado }: { error: string | null; enviando: boolean; boton: ReactNode; cancelar?: () => void; desactivado?: boolean }) {
  return (
    <>
      {error && <MensajeError texto={error} />}
      <div className="flex gap-2">
        {cancelar && (
          <button type="button" className="btn-secundario flex-1" onClick={cancelar}>
            Cancelar
          </button>
        )}
        <button className="btn-primario flex-1" disabled={enviando || desactivado}>
          {enviando && <LoaderCircle className="size-4 animate-spin" />} {boton}
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Fechas: siempre en la hora del centro de México, sin importar cómo esté el teléfono

const MX = 'America/Mexico_City';
const DIA_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: MX });
const HORA = new Intl.DateTimeFormat('es-MX', { timeZone: MX, hour: 'numeric', minute: '2-digit' });
const HORA_24 = new Intl.DateTimeFormat('en-GB', { timeZone: MX, hour: '2-digit', minute: '2-digit' });
const CORTO = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const CORTO_ANO = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const LARGO = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** Día (AAAA-MM-DD) de un momento; sin nada, hoy. */
export const diaMx = (iso?: string) => DIA_ISO.format(iso ? new Date(iso) : new Date());
export const horaMx = (iso: string) => HORA.format(new Date(iso));
export const hora24 = (iso?: string) => HORA_24.format(iso ? new Date(iso) : new Date());
const medio = (d: string) => new Date(`${d}T12:00:00Z`);
export const sumarDias = (d: string, n: number) => new Date(medio(d).getTime() + n * 86_400_000).toISOString().slice(0, 10);
export const diaCorto = (d: string) => (d.slice(0, 4) === diaMx().slice(0, 4) ? CORTO : CORTO_ANO).format(medio(d));
export const diaLargo = (d: string) => LARGO.format(medio(d));
/** «Hoy», «Mañana», «Ayer» o el día completo. */
export function diaCercano(d: string): string {
  const hoy = diaMx();
  if (d === hoy) return 'Hoy';
  if (d === sumarDias(hoy, 1)) return 'Mañana';
  if (d === sumarDias(hoy, -1)) return 'Ayer';
  const t = diaLargo(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}
/** Día y hora del centro de México (UTC−6 todo el año) → momento. */
/** «Hoy», «Mañana», «Ayer» o «27 dic»: para donde no cabe el día completo. */
export const diaBreve = (d: string) => (Math.abs(Date.parse(d) - Date.parse(diaMx())) <= 86_400_000 ? diaCercano(d) : diaCorto(d));
export const momentoMx = (dia: string, hora: string) => `${dia}T${hora}:00-06:00`;
/** Lunes de la semana de un día. */
export function lunesDe(d: string): string {
  const n = medio(d).getUTCDay();
  return sumarDias(d, n === 0 ? -6 : 1 - n);
}
/** «18:00» → «6:00 p.m.» */
export { hora12 } from '../shared/operacion';

// ---------------------------------------------------------------------------
// Contacto

export function enlaceWhats(tel: string | null | undefined, mensaje?: string): string {
  const d = (tel ?? '').replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `52${d}` : d}${mensaje ? `?text=${encodeURIComponent(mensaje)}` : ''}`;
}

/** Llamar y WhatsApp para un cliente o compañero. */
export function Contacto({ tel, mensaje }: { tel: string | null | undefined; mensaje?: string }) {
  if (!tel) return null;
  return (
    <span className="inline-flex gap-1.5">
      <a href={`tel:${tel.replace(/\s/g, '')}`} className="btn-secundario px-2.5 py-1.5 text-xs" aria-label={`Llamar al ${tel}`}>
        <Phone className="size-3.5" /> Llamar
      </a>
      <a href={enlaceWhats(tel, mensaje)} target="_blank" rel="noopener noreferrer" className="btn-secundario px-2.5 py-1.5 text-xs" aria-label={`WhatsApp al ${tel}`}>
        <MessageCircle className="size-3.5" /> WhatsApp
      </a>
    </span>
  );
}

/** Botones de una sola opción (para listas cortas). */
export function Opciones<T extends string>({ valor, opciones, elegir, columnas = 'grid-cols-3' }: { valor: T; opciones: { valor: T; nombre: ReactNode }[]; elegir: (v: T) => void; columnas?: string }) {
  return (
    <div className={`grid gap-1.5 ${columnas}`}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => elegir(o.valor)}
          className={`min-h-10 rounded-xl px-2 py-1.5 text-sm font-semibold ring-1 ring-inset transition ${valor === o.valor ? 'bg-marca-800 text-white ring-marca-800' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}
        >
          {o.nombre}
        </button>
      ))}
    </div>
  );
}

/** Pestañas de una pantalla. */
export function Pestanas<T extends string>({ valor, opciones, elegir }: { valor: T; opciones: { valor: T; nombre: string; n?: number }[]; elegir: (v: T) => void }) {
  return (
    <div className="no-imprimir mb-4 flex gap-1 rounded-2xl bg-slate-200/70 p-1" role="tablist">
      {opciones.map((o) => (
        <button
          key={o.valor}
          role="tab"
          aria-selected={valor === o.valor}
          onClick={() => elegir(o.valor)}
          className={`h-10 min-w-0 flex-1 truncate rounded-xl px-2 text-sm font-semibold transition ${valor === o.valor ? 'bg-white text-marca-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {o.nombre}
          {o.n !== undefined && <span className="ml-1 text-xs font-bold text-slate-400 tabular-nums">{o.n}</span>}
        </button>
      ))}
    </div>
  );
}
