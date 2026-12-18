/** true en la versión de demostración: el servidor y los datos de ejemplo corren dentro del navegador. */
export const DEMO = import.meta.env.MODE === 'demo';

/** true en la versión web beta publicada: la demo con su propia dirección, instalable y que se actualiza sola. */
export const WEB = import.meta.env.VITE_WEB === '1';

/**
 * La versión web son dos sitios con el mismo código: el catálogo para clientes («Trébol Agencias», en la dirección
 * principal) y la app del equipo («Grupo Trébol», en /equipo/, instalable).
 */
export const SITIO_CLIENTES = WEB && import.meta.env.VITE_SITIO === 'clientes';
const sinBarra = (b: string) => b.replace(/\/$/, '');
/** Dirección (ruta) de una página del catálogo para clientes. */
export const rutaClientes = (ruta = '/') => `${sinBarra(import.meta.env.VITE_BASE_CLIENTES ?? '')}${ruta}`;
/** Dirección (ruta) de una página de la app del equipo. */
export const rutaEquipo = (ruta = '/') => `${sinBarra(import.meta.env.VITE_BASE_EQUIPO ?? '')}${ruta}`;

/** Versión con la que se compiló (solo en la versión web). */
export const VERSION = {
  numero: import.meta.env.VITE_VERSION ?? '',
  fecha: import.meta.env.VITE_FECHA ?? '',
  commit: import.meta.env.VITE_COMMIT ?? '',
};

/** ¿Está abierta como app instalada (y no en una pestaña del navegador)? */
export const comoApp = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone;

export interface ServidorDemo {
  fetch(req: Request): Promise<Response>;
  urlFoto(id: string): string;
  reiniciar(): Promise<void>;
}

let servidor: ServidorDemo | null = null;
export const servidorDemo = () => servidor;
export function ponerServidorDemo(s: ServidorDemo) {
  servidor = s;
}

/** Contraseña de las cuentas de la demostración. */
export const PASSWORD_DEMO = 'demo1234';
