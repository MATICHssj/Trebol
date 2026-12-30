import type { Context, Next } from 'hono';
import type { Permiso } from '../shared/permisos';
import { esPermiso } from '../shared/permisos';
import type { App, UsuarioSesion } from './tipos';
import { ahora, error, hex, sha256Hex } from './util';

// PBKDF2 en Workers admite como máximo 100,000 iteraciones.
const ITERACIONES = 100_000;
const DIAS_SESION = 60;

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function desdeB64(s: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derivar(password: string, salt: Uint8Array<ArrayBuffer>, iteraciones: number): Promise<Uint8Array> {
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iteraciones }, clave, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await derivar(password, salt, ITERACIONES);
  return `pbkdf2$${ITERACIONES}$${b64(salt)}$${b64(h)}`;
}

export async function verificarPassword(password: string, guardado: string): Promise<boolean> {
  const [alg, it, salt, hash] = guardado.split('$');
  if (alg !== 'pbkdf2' || !it || !salt || !hash) return false;
  const h = await derivar(password, desdeB64(salt), Number(it));
  const esperado = desdeB64(hash);
  if (h.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h[i] ^ esperado[i];
  return diff === 0;
}

export function validarPassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 8) error(400, 'La contraseña debe tener al menos 8 caracteres');
  if (p.length > 200) error(400, 'La contraseña es demasiado larga');
  return p;
}

const VENTANA = 15 * 60_000;
/** Cuántos intentos se aguantan en 15 minutos: del mismo correo desde la misma conexión, del correo y de la conexión. */
const LIMITES = [8, 40, 80];

/** Cuenta el intento antes de revisar la contraseña (así muchos a la vez no se cuelan) y frena a quien lleva demasiados. */
export async function contarIntento(db: D1Database, email: string, ip: string): Promise<() => Promise<unknown>> {
  const claves = await Promise.all([`${email}|${ip}`, `correo ${email}`, `ip ${ip}`].map(sha256Hex));
  const desde = new Date(Date.now() - VENTANA).toISOString();
  const filas = await db.batch<{ n: number }>(
    claves.map((k) =>
      db
        .prepare(
          `INSERT INTO login_tries (key, n, started_at) VALUES (?1, 1, ?2)
           ON CONFLICT(key) DO UPDATE SET n = CASE WHEN started_at < ?3 THEN 1 ELSE n + 1 END, started_at = CASE WHEN started_at < ?3 THEN ?2 ELSE started_at END
           RETURNING n`,
        )
        .bind(k, ahora(), desde),
    ),
  );
  if (filas.some((f, i) => (f.results[0]?.n ?? 0) > LIMITES[i])) error(429, 'Demasiados intentos. Espera 15 minutos o pídele a tu gerente una contraseña temporal.');
  // Entró bien: ese intento no cuenta
  return () =>
    db.batch([
      db.prepare('DELETE FROM login_tries WHERE key = ? OR started_at < ?').bind(claves[0], desde),
      db.prepare('UPDATE login_tries SET n = MAX(0, n - 1) WHERE key IN (?, ?)').bind(claves[1], claves[2]),
    ]);
}

/** Deja pasar hasta `max` veces cada 15 minutos lo que se identifica con esa clave (se guarda su huella, no el dato). */
export async function frenar(db: D1Database, clave: string, max: number, mensaje: string) {
  const desde = new Date(Date.now() - VENTANA).toISOString();
  const f = await db
    .prepare(
      `INSERT INTO login_tries (key, n, started_at) VALUES (?1, 1, ?2)
       ON CONFLICT(key) DO UPDATE SET n = CASE WHEN started_at < ?3 THEN 1 ELSE n + 1 END, started_at = CASE WHEN started_at < ?3 THEN ?2 ELSE started_at END
       RETURNING n`,
    )
    .bind(await sha256Hex(clave), ahora(), desde)
    .first<{ n: number }>();
  if ((f?.n ?? 0) > max) error(429, mensaje);
}

export async function crearSesion(db: D1Database, userId: string): Promise<string> {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const vence = new Date(Date.now() + DIAS_SESION * 86_400_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(userId, ahora()),
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(
      await sha256Hex(token),
      userId,
      ahora(),
      vence,
    ),
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(ahora(), userId),
  ]);
  return token;
}

export function leerPermisos(json: string): Permiso[] {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr.filter(esPermiso) : [];
  } catch {
    return [];
  }
}

function tokenDe(c: Context): string | null {
  const h = c.req.header('Authorization');
  if (h?.startsWith('Bearer ')) return h.slice(7).trim() || null;
  return null;
}

/** Middleware: exige sesión válida de un usuario activo. */
export async function requiereSesion(c: Context<App>, next: Next) {
  const token = tokenDe(c);
  if (!token) error(401, 'Inicia sesión para continuar');
  const fila = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.phone, u.status, u.permissions, u.agency_id, a.name AS agency_name, u.role, u.area, u.temp_until,
            (SELECT GROUP_CONCAT(agency_id) FROM user_agencies ua WHERE ua.user_id = u.id) AS agencias
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(await sha256Hex(token), ahora())
    .first<Omit<UsuarioSesion, 'permissions' | 'agencias'> & { permissions: string; agencias: string | null }>();
  if (!fila) error(401, 'Tu sesión expiró. Vuelve a iniciar sesión');
  if (fila.status !== 'activo') error(403, 'Tu cuenta no está activa');
  // Con una contraseña temporal solo se puede poner la propia
  if (fila.temp_until && !/\/api\/(yo|yo\/password|auth\/salir)$/.test(c.req.path)) error(403, 'Primero cambia tu contraseña temporal.');
  const agencias = new Set((fila.agencias ?? '').split(',').filter(Boolean));
  if (fila.agency_id) agencias.add(fila.agency_id);
  c.set('user', { ...fila, permissions: leerPermisos(fila.permissions), agencias: [...agencias] });
  c.set('tokenHash', await sha256Hex(token));
  await next();
}

export function exigir(c: Context<App>, permiso: Permiso) {
  if (!c.var.user.permissions.includes(permiso)) {
    error(403, 'No tienes permiso para hacer esto. Pídele a un administrador que te lo dé.');
  }
}
