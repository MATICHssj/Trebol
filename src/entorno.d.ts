// Variables que se fijan al compilar (vite.config.ts).
interface ImportMetaEnv {
  /** '1' en la versión web beta publicada */
  readonly VITE_WEB?: string;
  /** Versión de la app (package.json) */
  readonly VITE_VERSION?: string;
  /** Fecha de compilación (ISO) */
  readonly VITE_FECHA?: string;
  /** Commit corto con el que se compiló */
  readonly VITE_COMMIT?: string;
  /** Dirección completa del sitio web publicado, con «/» al final (la usan los QR de la demo) */
  readonly VITE_SITIO?: string;
}

/** Datos del cliente (clientes/<id>.json) */
declare const __CLIENTE__: import('../shared/cliente').Cliente;

/** Mapa dibujado de la zona del cliente (src/mapa/base-<zona>.json) */
declare module '#mapa-base' {
  const base: { municipios: { n: string; e: string; c: [number, number]; p: [number, number][][] }[] };
  export default base;
}
