// Enlace que lleva el código QR de cada auto: /c/<id>.
//
// En la versión real la página consulta el auto en vivo con ese id. En la demo no hay servidor compartido (cada
// teléfono guarda sus propios datos), así que el enlace lleva también lo que se va a mostrar: los datos del auto que
// puede ver cualquiera (nunca placas, VIN, notas ni quién lo movió) y el nombre y los colores de la agencia.
// Así el QR abre bien en cualquier celular, aunque el auto se haya capturado en otro.
import type { Marca } from '../../shared/cliente';
import { esColor } from '../../shared/colores';
import { esEmblema } from '../../shared/emblema';
import type { Carro, CarroPublico } from '../../shared/tipos';
import { GRUPO } from '../grupo';
import { DEMO } from '../modo';

const hoyMexico = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/** Lo que ve quien escanea, con las mismas reglas del servidor (worker/rutas/publico.ts); null si no se muestra. */
export function fichaDesdeCarro(c: Carro): CarroPublico | null {
  const lugar = c.transito ? c.transito.to_agency_kind : c.agency_kind;
  if (!c.published || c.status !== 'disponible' || (lugar !== 'agencia' && lugar !== 'bodega')) return null;
  const vigente = !c.promo_until || c.promo_until >= hoyMexico();
  return {
    id: c.id,
    condition: c.condition,
    brand: c.brand,
    model: c.model,
    version: c.version,
    year: c.year,
    color: c.color,
    mileage: c.condition === 'nuevo' ? null : c.mileage,
    transmission: c.transmission,
    price: c.price,
    sale_price: vigente && c.sale_price !== null && c.price !== null && c.sale_price < c.price ? c.sale_price : null,
    promo_text: vigente ? c.promo_text : null,
    promo_until: vigente ? c.promo_until : null,
    stock_number: c.stock_number,
    public_description: c.public_description,
    fotos: [],
    agencia: c.transito ? null : c.agency_name,
    pide: { info: true, cita: true },
  };
}

// Formato: #f=campo,campo,…,v2 (cada campo con encodeURIComponent, que codifica las comas; espacio = +).
// Termina en «v2» para que WhatsApp no recorte el enlace si el último campo quedara vacío.
const FORMATO = 'v2';

const cod = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : encodeURIComponent(String(v)).replace(/%20/g, '+'));
const dec = (s: string | undefined) => (s ? decodeURIComponent(s.replace(/\+/g, ' ')) : '');
const num = (s: string | undefined) => {
  const n = Number(dec(s));
  return s && Number.isFinite(n) ? n : null;
};

function empacar(f: CarroPublico): string {
  return [
    f.condition === 'nuevo' ? 'n' : 's',
    f.brand,
    f.model,
    f.version,
    f.year,
    f.color,
    f.mileage,
    f.transmission,
    f.price,
    f.sale_price,
    f.promo_text,
    f.promo_until,
    f.stock_number,
    f.agencia,
    GRUPO.nombre,
    GRUPO.color.slice(1),
    GRUPO.acento.slice(1),
    // El logo no cabe en un código QR: va el emblema
    GRUPO.emblema,
    FORMATO,
  ]
    .map(cod)
    .join(',');
}

/** La marca que trae el enlace; si algo viene mal escrito, se queda la del sitio. */
function marcaDe(nombre: string | null, color: string, acento: string, emblema: string): Partial<Marca> {
  if (!nombre || !esColor(color) || !esColor(acento) || !esEmblema(emblema)) return {};
  return { nombre, corto: nombre, color, acento, emblema, logo: null };
}

/** ¿El enlace trae la ficha del auto? */
export const traeFicha = (hash: string) => hash.startsWith('#f=');

/** Lee la ficha y la marca que vienen en el enlace. null si no se entiende. */
export function fichaDelEnlace(hash: string, id: string): { carro: CarroPublico; marca: Partial<Marca> } | null {
  if (!traeFicha(hash)) return null;
  try {
    const p = hash.slice(3).split(',');
    if (p[18] !== FORMATO || !p[1] || !p[2]) return null;
    const texto = (i: number, max: number) => dec(p[i]).slice(0, max) || null;
    const fecha = texto(11, 10);
    return {
      carro: {
        id,
        condition: p[0] === 'n' ? 'nuevo' : 'seminuevo',
        brand: texto(1, 60)!,
        model: texto(2, 60)!,
        version: texto(3, 60),
        year: num(p[4]),
        color: texto(5, 40),
        mileage: num(p[6]),
        transmission: texto(7, 40),
        price: num(p[8]),
        sale_price: num(p[9]),
        promo_text: texto(10, 120),
        promo_until: fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null,
        stock_number: texto(12, 40),
        public_description: null,
        fotos: [],
        agencia: texto(13, 60),
        pide: { info: true, cita: true },
      },
      marca: marcaDe(texto(14, 40), `#${p[15]}`, `#${p[16]}`, p[17]),
    };
  } catch {
    return null;
  }
}

/** Dirección que abre el QR. En la demo apunta al sitio publicado, para que se pueda escanear con cualquier celular. */
export function enlaceAuto(id: string, ficha?: CarroPublico | null) {
  if (!DEMO) return `${window.location.origin}/c/${id}`;
  return `${import.meta.env.VITE_SITIO}c/${id}${ficha ? `#f=${empacar(ficha)}` : ''}`;
}
