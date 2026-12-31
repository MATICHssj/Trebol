/** true en la versión de demostración: el servidor y los datos de ejemplo corren dentro del navegador. */
export const DEMO = import.meta.env.MODE === 'demo';

/** true en la versión web beta publicada: la demo con su propia dirección, instalable y que se actualiza sola. */
export const WEB = import.meta.env.VITE_WEB === '1';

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
  /** El código de dos pasos que esa persona vería en su celular, o null si no lo tiene encendido */
  codigo(email?: string): Promise<string | null>;
  reiniciar(): Promise<void>;
}

let servidor: ServidorDemo | null = null;
export const servidorDemo = () => servidor;
export function ponerServidorDemo(s: ServidorDemo) {
  servidor = s;
}

/** Contraseña de las cuentas de la demostración. */
export const PASSWORD_DEMO = 'demo1234';
