import type { Permiso } from '../shared/permisos';

export interface Env {
  DB: D1Database;
}

export interface UsuarioSesion {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  permissions: Permiso[];
  agency_id: string | null;
  agency_name: string | null;
  role: string;
  /** Línea: 'nuevo', 'seminuevo' o null (las dos) */
  area: string | null;
  /** Todas las agencias a las que pertenece (la principal incluida) */
  agencias: string[];
}

export type App = {
  Bindings: Env;
  Variables: { user: UsuarioSesion; tokenHash: string };
};
