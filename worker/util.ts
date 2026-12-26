import { HTTPException } from 'hono/http-exception';

const ALFABETO = '23456789abcdefghijkmnpqrstuvwxyz';

/** Identificador aleatorio corto (sin caracteres que se confundan). */
export function nuevoId(largo = 12): string {
  const bytes = crypto.getRandomValues(new Uint8Array(largo));
  let s = '';
  for (const b of bytes) s += ALFABETO[b % ALFABETO.length];
  return s;
}

export function ahora(): string {
  return new Date().toISOString();
}

/**
 * Hora en que se registró algo en un teléfono sin señal (la manda al enviarlo después). Solo se acepta si es de las
 * últimas 72 horas; una hora futura (reloj adelantado) se toma como ahora.
 */
export function momentoRegistrado(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = Date.parse(v);
  const ya = Date.now();
  if (!Number.isFinite(t) || t > ya + 10 * 60_000 || t < ya - 72 * 3_600_000) return null;
  return new Date(Math.min(t, ya)).toISOString();
}

const SIN_SENAL = ' Se registró sin señal y se envió al volver la conexión.';
export const notaSinSenal = (cuando: string | null) => (cuando ? SIN_SENAL : '');

export function error(status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429, mensaje: string): never {
  throw new HTTPException(status, { message: mensaje });
}

/** Texto opcional: recorta y convierte vacío en null. */
export function texto(v: unknown, max = 500): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' && typeof v !== 'number') error(400, 'Dato con formato inválido');
  const s = String(v).trim();
  if (!s) return null;
  if (s.length > max) error(400, `Un texto excede ${max} caracteres`);
  return s;
}

/** Entero opcional (acepta "250,000" o "250 000"). */
export function entero(v: unknown, nombre: string, min = 0, max = 1_000_000_000): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[\s,$]/g, ''));
  if (!Number.isFinite(n) || !Number.isInteger(Math.round(n))) error(400, `${nombre} debe ser un número`);
  const r = Math.round(n);
  if (r < min || r > max) error(400, `${nombre} está fuera de rango`);
  return r;
}

export function hex(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(s: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

const PRECIO = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const NUMERO = new Intl.NumberFormat('es-MX');

export function fmtPrecio(n: number | null): string {
  return n === null ? 'sin precio' : PRECIO.format(n);
}

export function fmtNumero(n: number | null): string {
  return n === null ? '—' : NUMERO.format(n);
}

/** "hace 5 min", "hace 2 h", "hace 3 días". */
export function haceTexto(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

/** Fecha de hoy en la Ciudad de México, AAAA-MM-DD. */
export function hoyMexico(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
}

/** Valida una fecha AAAA-MM-DD opcional. */
export function fechaOpcional(v: unknown, nombre: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  const s = String(v).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) error(400, `${nombre}: escribe la fecha como AAAA-MM-DD`);
  return s;
}
