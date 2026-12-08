import { DEMO, servidorDemo } from './modo';

const CLAVE_TOKEN = DEMO ? 'trebol.demo.token' : 'trebol.token';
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

let alExpirar: (() => void) | null = null;
export function alExpirarSesion(fn: () => void) {
  alExpirar = fn;
}

export async function api<T = unknown>(
  ruta: string,
  opciones: { method?: string; body?: unknown; raw?: Blob; tipo?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  const token = leerToken();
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
    const init = { method: opciones.method ?? (body ? 'POST' : 'GET'), headers, body };
    const demo = servidorDemo();
    r = demo ? await demo.fetch(new Request(`https://demo.local/api${ruta}`, init)) : await fetch(`/api${ruta}`, init);
  } catch {
    throw new ErrorApi('Sin conexión. Revisa tu internet e intenta de nuevo.', 0);
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && token) {
      guardarToken(null);
      alExpirar?.();
    }
    throw new ErrorApi((datos as { error?: string }).error ?? `Error ${r.status}`, r.status);
  }
  return datos as T;
}

export function urlFoto(id: string): string {
  return DEMO ? (servidorDemo()?.urlFoto(id) ?? '') : `/api/fotos/${id}`;
}
