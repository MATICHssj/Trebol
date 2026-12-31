import type { Permiso } from '../shared/permisos';

export interface Env {
  DB: D1Database;
  /** Opcional: si existe, las fotos nuevas se guardan en R2 y no ocupan espacio de la base (ver wrangler.jsonc) */
  FOTOS?: R2Bucket;
  /** Opcional: claves para mandar avisos al celular (scripts/claves-avisos.mjs las crea) */
  VAPID_PUBLICA?: string;
  VAPID_PRIVADA?: string;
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
  /** Tiene una contraseña temporal: hasta cuándo sirve */
  temp_until: string | null;
  /** Encendió la verificación en dos pasos */
  dos_pasos: boolean;
  /** Todas las agencias a las que pertenece (la principal incluida) */
  agencias: string[];
}

export type App = {
  Bindings: Env;
  Variables: { user: UsuarioSesion; tokenHash: string };
};
