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
  /** Sitio de la versión web: 'clientes' (Trébol Agencias, el catálogo) o 'equipo' (Grupo Trébol) */
  readonly VITE_SITIO?: string;
  /** Ruta base de cada sitio en la versión web */
  readonly VITE_BASE_CLIENTES?: string;
  readonly VITE_BASE_EQUIPO?: string;
  /** Grupo de agencias: sin valor (Grupo Trébol) o 'dalton' (demostración para Grupo Dalton) */
  readonly VITE_GRUPO?: string;
}
