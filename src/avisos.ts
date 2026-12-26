// La campana: avisos de quien está usando la app. Se consultan cada cierto tiempo y al volver a la app; lo nuevo se
// muestra además como tarjeta (src/componentes/Avisos.tsx).
import { useEffect, useSyncExternalStore } from 'react';
import type { Aviso } from '../shared/tipos';
import { api, leerToken } from './api';
import { DEMO } from './modo';

interface Estado {
  avisos: Aviso[];
  sin_leer: number;
  /** El que acaba de llegar, para mostrarlo arriba de la pantalla */
  nuevo: Aviso | null;
}
const VACIO: Estado = { avisos: [], sin_leer: 0, nuevo: null };
let estado = VACIO;
let vistos = new Set<string>();
let sesion: string | null = null;
let primera = true;
const oyentes = new Set<() => void>();
const poner = (e: Estado) => {
  estado = e;
  oyentes.forEach((f) => f());
};

export async function consultarAvisos() {
  const token = leerToken();
  if (token !== sesion) {
    sesion = token;
    vistos = new Set();
    primera = true;
    poner(VACIO);
  }
  if (!token || document.visibilityState === 'hidden') return;
  try {
    const r = await api<{ avisos: Aviso[]; sin_leer: number }>('/avisos');
    if (token !== leerToken()) return;
    // Al abrir la app solo salta lo de los últimos minutos; lo demás está en la campana
    const reciente = (a: Aviso) => !a.read_at && !vistos.has(a.id) && (!primera || Date.now() - Date.parse(a.created_at) < 10 * 60_000);
    const nuevo = r.avisos.find(reciente) ?? null;
    r.avisos.forEach((a) => vistos.add(a.id));
    primera = false;
    poner({ ...r, nuevo: nuevo ?? estado.nuevo });
  } catch {
    /* sin señal: se vuelve a intentar */
  }
}

export const cerrarNuevo = () => poner({ ...estado, nuevo: null });

/** Marca uno como leído; sin id, todos. */
export async function marcarLeidos(id?: string) {
  const t = new Date().toISOString();
  const avisos = estado.avisos.map((a) => (!id || a.id === id ? { ...a, read_at: a.read_at ?? t } : a));
  poner({ avisos, sin_leer: id ? avisos.filter((a) => !a.read_at).length : 0, nuevo: estado.nuevo?.id === id || !id ? null : estado.nuevo });
  await api('/avisos/leidos', { body: id ? { id } : {} }).catch(() => {});
}

const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};
export const useAvisos = () => useSyncExternalStore(suscribir, () => estado);

/** Mantiene la campana al día mientras la app está abierta. */
export function useConsultaAvisos(persona: string | undefined) {
  useEffect(() => {
    consultarAvisos();
    const cada = window.setInterval(consultarAvisos, DEMO ? 5_000 : 45_000);
    document.addEventListener('visibilitychange', consultarAvisos);
    // La notificación del celular avisa a la app abierta para que se actualice
    const mensaje = (e: MessageEvent) => (e.data as { tipo?: string })?.tipo === 'aviso' && consultarAvisos();
    navigator.serviceWorker?.addEventListener('message', mensaje);
    return () => {
      window.clearInterval(cada);
      document.removeEventListener('visibilitychange', consultarAvisos);
      navigator.serviceWorker?.removeEventListener('message', mensaje);
    };
  }, [persona]);
}

// ---------------------------------------------------------------------------
// Notificaciones en este teléfono

export type EstadoTelefono = 'activado' | 'apagado' | 'bloqueado' | 'no_se_puede' | 'instalar' | 'sin_configurar' | 'demo';

async function registro() {
  return 'serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined;
}
const aBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function estadoTelefono(): Promise<EstadoTelefono> {
  if (DEMO) return 'demo';
  const { clave } = await api<{ clave: string | null }>('/avisos/telefono');
  if (!clave) return 'sin_configurar';
  if (!('PushManager' in window) || !('Notification' in window)) {
    // En iPhone solo funciona con la app en la pantalla de inicio
    return /iPhone|iPad/.test(navigator.userAgent) ? 'instalar' : 'no_se_puede';
  }
  if (Notification.permission === 'denied') return 'bloqueado';
  const r = await registro();
  if (!r) return 'no_se_puede';
  return (await r.pushManager.getSubscription()) ? 'activado' : 'apagado';
}

export async function activarTelefono() {
  const { clave } = await api<{ clave: string | null }>('/avisos/telefono');
  const r = await registro();
  if (!clave || !r) throw new Error('Este navegador no puede recibir avisos.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('No diste permiso para las notificaciones.');
  const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) });
  await api('/avisos/telefono', { body: s.toJSON() });
}

/** Al apagarlos, y también al cerrar sesión: los avisos de una persona no deben llegar al teléfono de otra. */
export async function apagarTelefono() {
  const s = await (await registro())?.pushManager?.getSubscription();
  if (!s) return;
  await api('/avisos/telefono', { method: 'DELETE', body: { endpoint: s.endpoint } }).catch(() => {});
  await s.unsubscribe();
}
