// Identidad de la agencia que usa la app: nombre, colores y logo. Se fija al compilar con CLIENTE=<id> (clientes/<id>.json;
// sin valor, «tu-agencia») y desde la app no se puede cambiar.
import type { Cliente, Marca } from '../shared/cliente';
import { variablesDeColor } from '../shared/colores';

/** El cliente con el que se compiló esta versión (lo pone vite.config.ts). */
export const CLIENTE: Cliente = __CLIENTE__;

const { nombre, corto, lema, color, acento, emblema, logo } = CLIENTE;
export const GRUPO: Marca = { nombre, corto, lema, color, acento, emblema, logo };

/** Prefijo de lo que se guarda en el navegador, para que dos clientes no se mezclen. */
export const CLAVE = CLIENTE.id;

/**
 * Solo para la ficha del QR de la demo: el sitio de prueba es uno para todos los clientes, así que el enlace trae el
 * nombre y los colores de la agencia. Se llama antes de pintar la página.
 */
export function usarMarcaDelEnlace(m: Partial<Marca>) {
  Object.assign(GRUPO, m);
  const tonos = variablesDeColor(GRUPO.color, GRUPO.acento);
  for (const [k, v] of Object.entries(tonos)) document.documentElement.style.setProperty(k, v);
  document.title = GRUPO.nombre;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tonos['--color-marca-800']);
}
