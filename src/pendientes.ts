// Movimientos registrados sin señal. En patios y talleres a veces no hay internet: la salida, la llegada o el aviso
// se guardan en este teléfono y se envían solos, en orden, al volver la señal. Si mientras tanto algo cambió
// (otra persona movió el carro, el chofer ya lleva otro), el servidor lo rechaza con su explicación y aquí se
// muestra: nunca se guarda nada encima de lo que ya registró alguien más.
import { useEffect, useState } from 'react';
import { alCambiarSenal, api, ErrorApi, leerToken, sinSenalSimulada } from './api';
import { CLAVE as CLAVE_CLIENTE } from './grupo';
import { DEMO } from './modo';

export interface Pendiente {
  id: string;
  ruta: string;
  body: Record<string, unknown>;
  /** Qué es, en palabras: «Salida del Toyota Yaris a Toyota Patria» */
  titulo: string;
  carro_id: string;
  /** Cuándo se registró en el teléfono */
  creado: string;
  /** Sesión de quien lo registró: se envía a su nombre aunque después entre otra persona */
  token: string | null;
}

export interface Rechazado extends Pendiente {
  motivo: string;
}

interface Estado {
  cola: Pendiente[];
  rechazados: Rechazado[];
  /** Lo último que se envió bien (para avisar «Listo») */
  enviados: string[];
  enviando: boolean;
}

const CLAVE = `${CLAVE_CLIENTE}${DEMO ? '.demo' : ''}.pendientes`;
let estado: Estado = { cola: [], rechazados: [], enviados: [], enviando: false };
const oyentes = new Set<(e: Estado) => void>();

function leer() {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as Partial<Estado> | null;
    if (v) estado = { ...estado, cola: v.cola ?? [], rechazados: v.rechazados ?? [] };
  } catch {
    /* sin almacenamiento */
  }
}
function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify({ cola: estado.cola, rechazados: estado.rechazados }));
  } catch {
    /* sin almacenamiento: la cola dura mientras la página esté abierta */
  }
}
function cambiar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  guardar();
  oyentes.forEach((fn) => fn(estado));
}

/**
 * Intenta enviar ahora. Si no hay señal lo guarda en el teléfono y regresa 'guardado'.
 * Cualquier otro error (conflicto, permiso) se lanza igual que con api().
 */
export async function enviarOGuardar(ruta: string, body: Record<string, unknown>, info: { titulo: string; carro_id: string }): Promise<'enviado' | 'guardado'> {
  // Si ya hay algo esperando, va detrás para respetar el orden
  if (estado.cola.length === 0) {
    try {
      await api(ruta, { body });
      return 'enviado';
    } catch (e) {
      if (!(e instanceof ErrorApi) || e.status !== 0) throw e;
    }
  }
  const creado = new Date().toISOString();
  cambiar({
    cola: [...estado.cola, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ruta, body: { ...body, cuando: creado }, ...info, creado, token: leerToken() }],
  });
  // Si ya hay señal (solo esperaba su turno), sale de inmediato
  void sincronizar();
  return 'guardado';
}

let corriendo = false;
/** Envía lo guardado, en orden. Se detiene en cuanto vuelve a faltar la señal. */
export async function sincronizar() {
  if (corriendo || estado.cola.length === 0 || sinSenalSimulada()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  corriendo = true;
  cambiar({ enviando: true });
  const enviados: string[] = [];
  try {
    while (estado.cola.length > 0) {
      const p = estado.cola[0];
      try {
        await api(p.ruta, { body: p.body, token: p.token });
        enviados.push(p.titulo);
        cambiar({ cola: estado.cola.slice(1) });
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 0) break;
        const motivo =
          e instanceof ErrorApi && e.status === 401 ? 'La sesión de quien lo registró se cerró antes de enviarlo. Vuelve a registrarlo.' : (e as Error).message;
        cambiar({ cola: estado.cola.slice(1), rechazados: [...estado.rechazados, { ...p, motivo }] });
      }
    }
  } finally {
    corriendo = false;
    cambiar({ enviando: false, ...(enviados.length ? { enviados } : {}) });
    if (enviados.length || estado.rechazados.length) window.dispatchEvent(new Event('datos:sincronizados'));
  }
}

export function descartarRechazado(id: string) {
  cambiar({ rechazados: estado.rechazados.filter((r) => r.id !== id) });
}
export function olvidarEnviados() {
  cambiar({ enviados: [] });
}
/** Demo: al reiniciar los datos se vacía también lo guardado. */
export function vaciarPendientes() {
  cambiar({ cola: [], rechazados: [], enviados: [] });
}

let iniciado = false;
/** Se llama una vez al abrir la app: reintenta al volver la señal, al volver a la app y cada 20 s. */
export function iniciarPendientes() {
  if (iniciado) return;
  iniciado = true;
  leer();
  // Con la app abierta en dos pestañas, las dos ven la misma cola
  window.addEventListener('storage', (e) => {
    if (e.key !== CLAVE) return;
    leer();
    oyentes.forEach((fn) => fn(estado));
  });
  window.addEventListener('online', () => void sincronizar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sincronizar();
  });
  alCambiarSenal((sin) => {
    if (!sin) void sincronizar();
  });
  setInterval(() => void sincronizar(), 20_000);
  void sincronizar();
}

export function usePendientes(): Estado {
  const [e, setE] = useState(estado);
  useEffect(() => {
    oyentes.add(setE);
    setE(estado);
    return () => {
      oyentes.delete(setE);
    };
  }, []);
  return e;
}

export function useSinSenal(): boolean {
  const [v, setV] = useState(sinSenalSimulada());
  useEffect(() => alCambiarSenal(setV), []);
  return v;
}
