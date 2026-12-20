// Enlaces a Trébol Agencias (el sitio para clientes) y, en la versión beta, la ficha del auto dentro del enlace.
//
// En la beta cada teléfono guarda sus propios datos: un auto que el equipo da de alta o cambia en su celular
// no existe (o tiene otro precio) en el celular del cliente. Para que el QR del parabrisas y el enlace de
// WhatsApp abran el auto correcto en cualquier teléfono, el enlace lleva los datos que el cliente puede ver
// (los mismos del catálogo; nunca placas, VIN, notas ni quién lo movió). En la versión real, con los datos
// compartidos, el enlace es solo /c/<id> y la página consulta el auto en vivo.
import type { Carro, CarroPublico } from '../../shared/tipos';
import { DEMO, rutaClientes, WEB } from '../modo';

/** Dirección completa de una página del catálogo para clientes. */
export function enlacePublico(ruta: string) {
  if (DEMO && !WEB) return `https://trebol.app${ruta}`;
  if (WEB) return `${window.location.origin}${rutaClientes(ruta)}`;
  return `${window.location.origin}${ruta}`;
}

/** Solo en la beta publicada: el enlace lleva los datos del auto. */
export const FICHA_EN_ENLACE = DEMO && WEB;

const hoyMexico = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());

/** Lo que un cliente ve del auto, con las mismas reglas del catálogo; null si no se muestra a clientes. */
export function fichaDesdeCarro(c: Carro): CarroPublico | null {
  const destino = c.transito
    ? { id: c.transito.to_agency_id, name: c.transito.to_agency_name, kind: c.transito.to_agency_kind, lat: c.transito.to_agency_lat, lng: c.transito.to_agency_lng }
    : c.agency_id
      ? { id: c.agency_id, name: c.agency_name ?? '', kind: c.agency_kind, lat: c.agency_lat, lng: c.agency_lng }
      : null;
  if (!c.published || c.status !== 'disponible' || !destino || (destino.kind !== 'agencia' && destino.kind !== 'bodega')) return null;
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
    cover_photo_id: c.cover_photo_id,
    public_description: c.public_description,
    en_camino: !!c.transito,
    agencia: { id: destino.id, name: destino.name, address: null, phone: null, lat: destino.lat, lng: destino.lng },
  };
}

// Formato: #f=campo,campo,…,v1 (cada campo con encodeURIComponent, que codifica las comas; espacio = +).
// Termina en «v1» para que WhatsApp no recorte el enlace si el último campo quedara vacío.
const MARCA = 'v1';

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
    f.agencia?.id,
    f.agencia?.name,
    f.en_camino ? 1 : '',
    MARCA,
  ]
    .map(cod)
    .join(',');
}

/** Lee la ficha que viene en el enlace (#f=…). null si no hay o no se entiende. */
export function fichaDelEnlace(hash: string, id: string): CarroPublico | null {
  if (!hash.startsWith('#f=')) return null;
  try {
    const p = hash.slice(3).split(',');
    if (p[16] !== MARCA || !p[1] || !p[2]) return null;
    const texto = (i: number) => dec(p[i]) || null;
    const fecha = texto(11);
    return {
      id,
      condition: p[0] === 'n' ? 'nuevo' : 'seminuevo',
      brand: dec(p[1]).slice(0, 60),
      model: dec(p[2]).slice(0, 60),
      version: texto(3)?.slice(0, 60) ?? null,
      year: num(p[4]),
      color: texto(5)?.slice(0, 40) ?? null,
      mileage: num(p[6]),
      transmission: texto(7)?.slice(0, 40) ?? null,
      price: num(p[8]),
      sale_price: num(p[9]),
      promo_text: texto(10)?.slice(0, 120) ?? null,
      promo_until: fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : null,
      stock_number: texto(12)?.slice(0, 40) ?? null,
      cover_photo_id: null,
      public_description: null,
      fotos: [],
      en_camino: p[15] === '1',
      agencia: p[13] ? { id: dec(p[13]), name: dec(p[14]).slice(0, 60), address: null, phone: null, lat: null, lng: null } : null,
    };
  } catch {
    return null;
  }
}

/** Enlace a la página del auto para clientes (lo que lleva el QR del parabrisas y lo que se comparte). */
export function enlaceAuto(id: string, ficha?: CarroPublico | null) {
  const base = enlacePublico(`/c/${id}`);
  return FICHA_EN_ENLACE && ficha ? `${base}#f=${empacar(ficha)}` : base;
}
