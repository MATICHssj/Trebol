// Ficha de cada agencia o grupo que usa el software (clientes/<id>.json) y su personalización.
import { esColor } from './colores.ts';
import { esEmblema, type Emblema } from './emblema.ts';

/** Lo que se personaliza: sale en la app del personal, en las etiquetas y en la página que abre el QR. */
export interface Marca {
  /** «Grupo Trébol», «Autos Pérez» */
  nombre: string;
  /** En frases cortas: «Abriendo Trébol…» */
  corto: string;
  /** Subtítulo junto al logo */
  lema: string;
  /** Color principal y de acento, en #rrggbb */
  color: string;
  acento: string;
  emblema: Emblema;
  /** Logo propio como imagen (data:image/…); si no hay, se usa el emblema */
  logo: string | null;
}

/** Lugar de los datos de ejemplo (ver LUGARES en shared/demo.ts): lo que un cliente no cambia queda como está. */
export interface LugarDemo {
  name?: string;
  brand?: string | null;
  address?: string;
  notes?: string | null;
  lat?: number;
  lng?: number;
}

export interface Cliente extends Marca {
  /** Nombre del archivo: también separa los datos guardados en el navegador entre un cliente y otro */
  id: string;
  /** Aviso fijo en la demostración (por ejemplo, que no es un sitio oficial) */
  aviso?: string;
  /** Marca que se propone al dar de alta un auto, si la agencia vende una sola */
  marcaInicial?: string;
  mapa: {
    /** Mapa dibujado que usa la demo (sin internet): src/mapa/base-<zona>.json */
    base: 'cdmx' | 'gdl';
    centro: [number, number];
    /** Zona donde están las agencias, para los textos de ayuda */
    zona: string;
  };
  /** Nombres y ubicación de los lugares en los datos de ejemplo */
  lugares?: Record<string, LugarDemo>;
}

/** Un logo ya reducido pesa mucho menos; el tope evita que se guarde una foto completa. */
export const LOGO_MAXIMO = 200_000;
const LOGO = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/;

const linea = (x: unknown, max: number) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Revisa una personalización (de la pantalla, de la base o de un enlace) y deja solo lo que sirve.
 * Lo que venga vacío o mal escrito no se incluye: en su lugar se queda lo de clientes/<id>.json.
 */
export function limpiarMarca(x: unknown): Partial<Marca> {
  if (!x || typeof x !== 'object') return {};
  const m = x as Record<string, unknown>;
  const r: Partial<Marca> = {};
  const nombre = linea(m.nombre, 40);
  const corto = linea(m.corto, 20);
  const lema = linea(m.lema, 60);
  if (nombre) r.nombre = nombre;
  if (corto || nombre) r.corto = corto || nombre.slice(0, 20).trim();
  if (lema) r.lema = lema;
  if (esColor(m.color)) r.color = m.color.toLowerCase();
  if (esColor(m.acento)) r.acento = m.acento.toLowerCase();
  if (esEmblema(m.emblema)) r.emblema = m.emblema;
  if (m.logo === null) r.logo = null;
  else if (typeof m.logo === 'string' && m.logo.length <= LOGO_MAXIMO && LOGO.test(m.logo)) r.logo = m.logo;
  return r;
}
