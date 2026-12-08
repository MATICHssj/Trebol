// Utilidades de mapas: tipos de ubicación, leer coordenadas de enlaces y armar enlaces de navegación.

export type TipoUbicacion = 'agencia' | 'taller' | 'bodega' | 'otro';

export const TIPOS_UBICACION: { valor: TipoUbicacion; nombre: string; plural: string }[] = [
  { valor: 'agencia', nombre: 'Agencia', plural: 'Agencias' },
  { valor: 'taller', nombre: 'Taller', plural: 'Talleres' },
  { valor: 'bodega', nombre: 'Bodega o patio', plural: 'Bodegas y patios' },
  { valor: 'otro', nombre: 'Otro lugar', plural: 'Otros lugares' },
];

export function esTipoUbicacion(x: unknown): x is TipoUbicacion {
  return typeof x === 'string' && TIPOS_UBICACION.some((t) => t.valor === x);
}

export interface Punto {
  lat: number;
  lng: number;
}

/** Coordenadas válidas (y no el 0,0 que a veces aparece por error). */
export function puntoValido(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)
  );
}

const NUM = '(-?\\d{1,3}(?:\\.\\d+)?)';

/**
 * Saca coordenadas de un enlace de Google Maps, Waze, Apple Maps u OpenStreetMap, o de texto como "19.43, -99.13".
 * Si el enlace es de un lugar (/place/...), también devuelve su nombre.
 */
export function leerEnlaceMapa(texto: string): (Punto & { nombre?: string }) | null {
  const t = texto.trim();
  if (!t) return null;
  let u = t;
  try {
    u = decodeURIComponent(t.replace(/\+/g, ' '));
  } catch {
    /* se usa tal cual */
  }
  const nombre = u.match(/\/place\/([^/@?]+)/)?.[1]?.trim();
  const patrones = [
    new RegExp(`!3d${NUM}!4d${NUM}`), // punto exacto del lugar en Google Maps
    new RegExp(`[?&](?:q|query|ll|destination|daddr|center|sll)=${NUM},\\s*${NUM}`),
    new RegExp(`@${NUM},${NUM}`), // centro de la vista
    new RegExp(`#map=\\d+/${NUM}/${NUM}`), // OpenStreetMap
    new RegExp(`^${NUM}\\s*,\\s*${NUM}$`), // texto "lat, lng"
    new RegExp(`geo:${NUM},${NUM}`),
  ];
  for (const re of patrones) {
    const m = u.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (puntoValido(lat, lng)) return { lat, lng, ...(nombre ? { nombre } : {}) };
    }
  }
  return null;
}

/** ¿Es un enlace corto que hay que abrir para ver a dónde lleva? */
export function esEnlaceCorto(texto: string): boolean {
  return /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\//i.test(texto.trim());
}

export function enlaceComoLlegar(p: Punto): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
}

export function enlaceWaze(p: Punto): string {
  return `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
}

export function enlaceVerEnMapa(p: Punto): string {
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
}
