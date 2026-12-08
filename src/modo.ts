/** true en la versión de demostración (artefacto): el servidor corre dentro del navegador. */
export const DEMO = import.meta.env.MODE === 'demo';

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
