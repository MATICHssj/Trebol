import { useCallback, useEffect, useRef, useState } from 'react';
import { ESTADOS_CARRO, type EstadoCarro } from '../shared/tipos';

const PRECIO = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const NUMERO = new Intl.NumberFormat('es-MX');
const FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const RELATIVO = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export const precio = (n: number | null | undefined) => (n === null || n === undefined ? null : PRECIO.format(n));
export const numero = (n: number | null | undefined) => (n === null || n === undefined ? null : NUMERO.format(n));
export const fecha = (iso: string) => FECHA.format(new Date(iso));

export function hace(iso: string): string {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 60) return 'hace un momento';
  if (a < 3600) return RELATIVO.format(Math.round(s / 60), 'minute');
  if (a < 86400) return RELATIVO.format(Math.round(s / 3600), 'hour');
  if (a < 86400 * 30) return RELATIVO.format(Math.round(s / 86400), 'day');
  return FECHA.format(new Date(iso));
}

/** Días completos desde una fecha (por ejemplo, días en inventario desde el alta). */
export const diasDesde = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));

/** Rango de antigüedad en inventario. */
export function rangoAntiguedad(dias: number): { clave: string; nombre: string; color: string } {
  if (dias > 90) return { clave: 'mas90', nombre: 'Más de 90 días', color: 'bg-red-100 text-red-800' };
  if (dias > 60) return { clave: 'de61a90', nombre: '61 a 90 días', color: 'bg-amber-100 text-amber-800' };
  if (dias > 30) return { clave: 'de31a60', nombre: '31 a 60 días', color: 'bg-sky-100 text-sky-800' };
  return { clave: 'hasta30', nombre: 'Hasta 30 días', color: 'bg-exito-100 text-exito-800' };
}

/** Horas transcurridas desde una fecha. */
export const horasDesde = (iso: string) => (Date.now() - new Date(iso).getTime()) / 3_600_000;

export const nombreEstado = (e: EstadoCarro) => ESTADOS_CARRO.find((x) => x.valor === e)?.nombre ?? e;

/**
 * A dónde lleva tocar un lugar: una agencia o bodega abre su panel con todos sus carros;
 * un taller u otro lugar, la lista de los carros que están ahí.
 */
export function enlaceLugar(a: { id: string; kind: string }, tipo: '' | 'nuevo' | 'seminuevo' = ''): string {
  if (a.kind === 'agencia' || a.kind === 'bodega') return `/agencia/${a.id}${tipo ? `?tipo=${tipo}` : ''}`;
  return `/buscar?agencia=${a.id}&estado=todos${tipo ? `&tipo=${tipo}` : ''}`;
}

/**
 * ¿Se marca como "tu agencia"? A quien está en varias se le marcan todas;
 * a quien está en todas (gerente general, Dirección), solo la principal.
 */
export function esMia(yo: { agencias: string[]; agency_id: string | null } | null | undefined, id: string, totalAgencias: number): boolean {
  if (!yo?.agencias.includes(id)) return false;
  return yo.agencias.length < totalAgencias || yo.agency_id === id;
}

export function tituloCarro(c: { brand: string; model: string; year: number | null }) {
  return `${c.brand} ${c.model}${c.year ? ` ${c.year}` : ''}`;
}

const COLORES: [RegExp, string][] = [
  [/blanc|perla/, '#f1f3f5'],
  [/negr/, '#1f2328'],
  [/plat|plateado/, '#c3c8cf'],
  [/gris|grafito|titanio/, '#7b8490'],
  [/roj|vino|guinda|marr[oó]n/, '#b3262d'],
  [/azul|marino/, '#1f4fa3'],
  [/verde/, '#2f7d4a'],
  [/amarill|dorad|oro/, '#d8a520'],
  [/naranj/, '#e0732a'],
  [/caf[eé]|chocolate|bronce|cobre/, '#7a4d2b'],
  [/beige|arena|champ/, '#d9c7a3'],
];

export function colorHex(nombre: string | null): string {
  if (!nombre) return '#9aa3ad';
  const n = nombre.toLowerCase();
  return COLORES.find(([re]) => re.test(n))?.[1] ?? '#9aa3ad';
}

/** Reduce una foto del celular a JPEG de tamaño razonable antes de subirla. */
// 1280 px y ~300 KB por foto bastan para verla bien en el celular y caben unas 1,700 en la base gratis (500 MB)
export async function reducirImagen(archivo: Blob, maximo = 1280): Promise<Blob> {
  let fuente: ImageBitmap | HTMLImageElement;
  try {
    fuente = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    fuente = await new Promise<HTMLImageElement>((ok, mal) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => mal(new Error('No se pudo leer la imagen'));
      img.src = URL.createObjectURL(archivo);
    });
  }
  const escala = Math.min(1, maximo / Math.max(fuente.width, fuente.height));
  const w = Math.round(fuente.width * escala);
  const h = Math.round(fuente.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = w;
  lienzo.height = h;
  lienzo.getContext('2d')!.drawImage(fuente, 0, 0, w, h);
  if (maximo <= 600) {
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.7));
    if (blob) return blob;
  }
  let mejor: Blob | null = null;
  for (const calidad of [0.8, 0.7, 0.6, 0.45]) {
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
    if (blob && blob.size < 300_000) return blob;
    if (blob && blob.size < 1_700_000) mejor = blob;
  }
  if (mejor) return mejor;
  throw new Error('La foto es demasiado grande');
}

/** Carga datos de la API con estado de carga, error y recarga. */
export function useDatos<T>(cargar: () => Promise<T>, deps: unknown[], refrescoMs = 0) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const fn = useRef(cargar);
  fn.current = cargar;
  const turno = useRef(0);

  const recargar = useCallback(async (silencioso = false) => {
    const mio = ++turno.current;
    if (!silencioso) setCargando(true);
    try {
      const d = await fn.current();
      if (mio === turno.current) {
        setDatos(d);
        setError(null);
      }
    } catch (e) {
      if (mio === turno.current && !silencioso) setError((e as Error).message);
    } finally {
      if (mio === turno.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Al enviarse lo que se guardó sin señal, se vuelve a leer lo que haya en pantalla
  useEffect(() => {
    const alSincronizar = () => void recargar(true);
    window.addEventListener('datos:sincronizados', alSincronizar);
    return () => window.removeEventListener('datos:sincronizados', alSincronizar);
  }, [recargar]);

  useEffect(() => {
    if (!refrescoMs) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') recargar(true);
    }, refrescoMs);
    return () => clearInterval(t);
  }, [refrescoMs, recargar]);

  return { datos, error, cargando, recargar, setDatos };
}

export function useDebounce<T>(valor: T, ms = 250): T {
  const [v, setV] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setV(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return v;
}
