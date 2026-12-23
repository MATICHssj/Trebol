// Identidad de la agencia que usa la app: nombre, colores y logo.
//  1. Al compilar se elige el cliente con CLIENTE=<id> (clientes/<id>.json; sin valor, «tu-agencia»).
//  2. Encima va lo que la agencia cambió en «Personalizar», que se guarda en su base de datos y se aplica al abrir la app.
import { useSyncExternalStore } from 'react';
import { limpiarMarca, type Cliente, type Marca } from '../shared/cliente';
import { variablesDeColor } from '../shared/colores';
import { iconoSvg } from '../shared/emblema';

/** El cliente con el que se compiló esta versión (lo pone vite.config.ts). */
export const CLIENTE: Cliente = __CLIENTE__;

const { nombre, corto, lema, color, acento, emblema, logo } = CLIENTE;
/** La marca con la que se compiló, sin los cambios hechos en la app. */
export const MARCA_ORIGINAL: Readonly<Marca> = { nombre, corto, lema, color, acento, emblema, logo };

/** La marca que se ve ahora mismo. Se lee al pintar; para volver a pintar cuando cambia, useMarca(). */
export const GRUPO: Marca = { ...MARCA_ORIGINAL };

/** Prefijo de lo que se guarda en el navegador, para que dos clientes no se mezclen. */
export const CLAVE = CLIENTE.id;
const CLAVE_MARCA = `${CLAVE}.marca`;

let version = 0;
const oyentes = new Set<() => void>();

/** Pone los colores, el título y el ícono de la pestaña según GRUPO. */
function pintar() {
  const raiz = document.documentElement;
  const tonos = variablesDeColor(GRUPO.color, GRUPO.acento);
  for (const [k, v] of Object.entries(tonos)) raiz.style.setProperty(k, v);
  document.title = GRUPO.nombre;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tonos['--color-marca-800']);
  const icono = GRUPO.logo ?? `data:image/svg+xml,${encodeURIComponent(iconoSvg({ emblema: GRUPO.emblema, nombre: GRUPO.nombre, fondo: tonos['--color-marca-700'] }))}`;
  const enlace = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (enlace) {
    enlace.removeAttribute('type');
    enlace.href = icono;
  }
}

/** Aplica una personalización encima de la original (null = la original). No la guarda: sirve también de vista previa. */
export function aplicarMarca(cambios: unknown) {
  Object.assign(GRUPO, MARCA_ORIGINAL, limpiarMarca(cambios));
  pintar();
  version++;
  oyentes.forEach((f) => f());
}

/** Aplica la personalización y la recuerda en este dispositivo, para abrir ya con ella (también sin internet). */
export function recordarMarca(cambios: Partial<Marca> | null) {
  aplicarMarca(cambios);
  try {
    if (cambios && Object.keys(cambios).length) localStorage.setItem(CLAVE_MARCA, JSON.stringify(cambios));
    else localStorage.removeItem(CLAVE_MARCA);
  } catch {
    /* sin almacenamiento: se vuelve a pedir al servidor cada vez */
  }
}

/** Al abrir: la última personalización conocida, sin esperar al servidor. */
export function marcaRecordada() {
  try {
    aplicarMarca(JSON.parse(localStorage.getItem(CLAVE_MARCA) ?? 'null'));
  } catch {
    aplicarMarca(null);
  }
}

/** Vuelve a pintar el componente (y lo que tenga dentro) cuando cambia la personalización. */
export function useMarca(): Marca {
  useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => version,
  );
  return GRUPO;
}
