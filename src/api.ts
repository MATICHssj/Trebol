import { DEMO, servidorDemo } from './modo';
import { CLAVE } from './grupo';

const CLAVE_TOKEN = DEMO ? `${CLAVE}.demo.token` : `${CLAVE}.token`;
let tokenEnMemoria: string | null = null;

export function leerToken(): string | null {
  try {
    return localStorage.getItem(CLAVE_TOKEN) ?? tokenEnMemoria;
  } catch {
    return tokenEnMemoria;
  }
}

export function guardarToken(token: string | null) {
  tokenEnMemoria = token;
  try {
    if (token) localStorage.setItem(CLAVE_TOKEN, token);
    else localStorage.removeItem(CLAVE_TOKEN);
  } catch {
    /* sin almacenamiento: la sesión dura mientras la página esté abierta */
  }
}

export class ErrorApi extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Demo: «Simular sin señal» hace que toda petición falle como si no hubiera internet
let sinSenal = false;
const oyentesSenal = new Set<(v: boolean) => void>();
export function sinSenalSimulada() {
  return sinSenal;
}
export function simularSinSenal(v: boolean) {
  if (!DEMO || v === sinSenal) return;
  sinSenal = v;
  oyentesSenal.forEach((fn) => fn(v));
}
export function alCambiarSenal(fn: (v: boolean) => void) {
  oyentesSenal.add(fn);
  return () => {
    oyentesSenal.delete(fn);
  };
}

let alExpirar: (() => void) | null = null;
export function alExpirarSesion(fn: () => void) {
  alExpirar = fn;
}

export async function api<T = unknown>(
  ruta: string,
  opciones: { method?: string; body?: unknown; raw?: Blob; tipo?: string; /** Sesión con la que se registró (envíos guardados sin señal) */ token?: string | null } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const propio = opciones.token === undefined;
  const token = propio ? leerToken() : opciones.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opciones.raw) {
    body = opciones.raw;
    headers['Content-Type'] = opciones.tipo ?? opciones.raw.type;
  } else if (opciones.body !== undefined) {
    body = JSON.stringify(opciones.body);
    headers['Content-Type'] = 'application/json';
  }
  let r: Response;
  try {
    if (sinSenal) throw new Error('sin señal (simulado)');
    const init = { method: opciones.method ?? (body ? 'POST' : 'GET'), headers, body };
    const demo = servidorDemo();
    r = demo ? await demo.fetch(new Request(`https://demo.local/api${ruta}`, init)) : await fetch(`/api${ruta}`, init);
  } catch {
    throw new ErrorApi('Sin conexión. Revisa tu internet e intenta de nuevo.', 0);
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && token && propio) {
      guardarToken(null);
      alExpirar?.();
    }
    throw new ErrorApi((datos as { error?: string }).error ?? `Error ${r.status}`, r.status);
  }
  return datos as T;
}

/** `chica`: la de las listas, que pesa unas ocho veces menos. */
export function urlFoto(id: string, chica = false): string {
  return DEMO ? (servidorDemo()?.urlFoto(id) ?? '') : `/api/fotos/${id}${chica ? '?chica=1' : ''}`;
}
