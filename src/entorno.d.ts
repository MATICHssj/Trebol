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
}
