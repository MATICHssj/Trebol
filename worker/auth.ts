import type { Context, Next } from 'hono';
import type { Permiso } from '../shared/permisos';
import { esPermiso } from '../shared/permisos';
import type { QuienDosPasos } from '../shared/datos';
import { leerAjuste } from './ajustes';
import type { App, UsuarioSesion } from './tipos';
import { ahora, error, hex, nuevoId, sha256Hex } from './util';

// PBKDF2 en Workers admite como máximo 100,000 iteraciones por llamada; se encadenan 6 vueltas para llegar a las 600,000 que recomienda OWASP.
const ITERACIONES = 100_000;
const VUELTAS = 6;
/** Una sesión dura hasta 30 días, y se cierra sola si pasa 7 días sin usarse. */
const DIAS_SESION = 30;
export const DIAS_SIN_USO = 7;

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function desdeB64(s: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derivar(password: string, salt: Uint8Array<ArrayBuffer>, iteraciones: number, vueltas: number): Promise<Uint8Array> {
  let x: Uint8Array<ArrayBuffer> = new TextEncoder().encode(password);
  for (let i = 0; i < vueltas; i++) {
    const clave = await crypto.subtle.importKey('raw', x, 'PBKDF2', false, ['deriveBits']);
    x = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iteraciones }, clave, 256));
  }
  return x;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const h = await derivar(password, salt, ITERACIONES, VUELTAS);
  return `pbkdf2$${ITERACIONES}x${VUELTAS}$${b64(salt)}$${b64(h)}`;
}

export async function verificarPassword(password: string, guardado: string): Promise<boolean> {
  const [alg, it, salt, hash] = guardado.split('$');
  if (alg !== 'pbkdf2' || !it || !salt || !hash) return false;
  const [iteraciones, vueltas = '1'] = it.split('x');
  const h = await derivar(password, desdeB64(salt), Number(iteraciones), Number(vueltas));
  const esperado = desdeB64(hash);
  if (h.length !== esperado.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i++) diff |= h[i] ^ esperado[i];
  return diff === 0;
}

/** Se guardó con menos vueltas que las de hoy: al entrar bien se vuelve a guardar. */
export const hashViejo = (guardado: string) => !guardado.startsWith(`pbkdf2$${ITERACIONES}x${VUELTAS}$`);
/** Para que un correo que no existe tarde lo mismo en contestar que uno que sí. */
export const HASH_DE_NADIE = `pbkdf2$${ITERACIONES}x${VUELTAS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;

const FACILES = /^(?:(.)\1+|0?123456789?0?|(?:contrase[nñ]a|password|qwerty|agencia|bienvenido|abc)[\d.!*]*|(?:1234|4321|abcd|qwer|asdf)+)$/i;
export function validarPassword(p: unknown, propios: (string | null | undefined)[] = []): string {
  if (typeof p !== 'string' || p.length < 8) error(400, 'La contraseña debe tener al menos 8 caracteres');
  if (p.length > 200) error(400, 'La contraseña es demasiado larga');
  if (FACILES.test(p)) error(400, 'Esa contraseña es de las primeras que se adivinan. Usa una frase o varias palabras.');
  const suyas = propios.flatMap((x) => (x ?? '').toLowerCase().split(/[@\s.]+/)).filter((x) => x.length >= 4);
  if (suyas.some((x) => p.toLowerCase().replace(/[\d.!*_-]+$/, '') === x)) error(400, 'Tu contraseña no puede ser tu nombre ni tu correo.');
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
export const soltar = async (db: D1Database, clave: string) => db.prepare('DELETE FROM login_tries WHERE key = ?').bind(await sha256Hex(clave)).run();

/** «Chrome en Android»: para reconocer cada equipo. */
export function equipo(c: { req: { header: (n: string) => string | undefined } }): string {
  const ua = c.req.header('User-Agent') || (typeof navigator === 'undefined' ? '' : navigator.userAgent) || '';
  const en = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const con = /Edg/.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return con && en ? `${con} en ${en}` : con || en || 'Equipo sin identificar';
}

export type TipoAcceso = 'entro' | 'equipo' | 'fallo' | 'cerro' | 'dos_pasos' | 'bajo' | 'borro' | 'ajuste';
export const anotarAcceso = (db: D1Database, userId: string | null, kind: TipoAcceso, detail: string, device: string | null = null) =>
  db.prepare('INSERT INTO access_log (id, user_id, kind, detail, device, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(nuevoId(), userId, kind, detail, device, ahora());

/** El navegador no manda la sesión al pedir una foto: va en esta cookie, que solo sirve para las fotos. */
export const cookieFotos = (token: string | null) =>
  `fotos=${token ?? ''}; Path=/api/fotos; HttpOnly; Secure; SameSite=Strict; Max-Age=${token ? DIAS_SESION * 86_400 : 0}`;

const sinUso = () => new Date(Date.now() - DIAS_SIN_USO * 86_400_000).toISOString();

/** ¿Quien pide la foto tiene su sesión abierta? */
export async function sesionDeFotos(c: Context<App>): Promise<boolean> {
  const token = tokenDe(c) ?? /(?:^|;\s*)fotos=([0-9a-f]{64})/.exec(c.req.header('Cookie') ?? '')?.[1];
  if (!token) return false;
  return !!(await c.env.DB.prepare(
    "SELECT 1 FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND s.last_seen_at > ? AND u.status = 'activo' AND u.temp_until IS NULL",
  )
    .bind(await sha256Hex(token), ahora(), sinUso())
    .first());
}

export async function crearSesion(db: D1Database, userId: string, device: string): Promise<string> {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const vence = new Date(Date.now() + DIAS_SESION * 86_400_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND (expires_at < ? OR last_seen_at < ?)').bind(userId, ahora(), sinUso()),
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, id, device, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(
      await sha256Hex(token),
      userId,
      ahora(),
      vence,
      nuevoId(16),
      device,
      ahora(),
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
    `SELECT u.id, u.name, u.email, u.phone, u.status, u.permissions, u.agency_id, a.name AS agency_name, u.role, u.area, u.temp_until, u.totp_secret IS NOT NULL AS dos_pasos, s.last_seen_at,
            (SELECT GROUP_CONCAT(agency_id) FROM user_agencies ua WHERE ua.user_id = u.id) AS agencias
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND s.last_seen_at > ?`,
  )
    .bind(await sha256Hex(token), ahora(), sinUso())
    .first<Omit<UsuarioSesion, 'permissions' | 'agencias' | 'dos_pasos'> & { permissions: string; agencias: string | null; dos_pasos: number; last_seen_at: string }>();
  if (!fila) error(401, 'Tu sesión expiró. Vuelve a iniciar sesión');
  if (fila.status !== 'activo') error(403, 'Tu cuenta no está activa');
  // Con una contraseña temporal solo se puede poner la propia
  if (fila.temp_until && !/\/api\/(yo|yo\/password|auth\/salir)$/.test(c.req.path)) error(403, 'Primero cambia tu contraseña temporal.');
  const { last_seen_at, ...persona } = fila;
  const u = { ...persona, dos_pasos: !!fila.dos_pasos };
  // Si el grupo exige la verificación en dos pasos, primero la enciende
  if (!fila.temp_until && !u.dos_pasos && !/\/api\/(yo(\/.*)?|auth\/salir)$/.test(c.req.path) && (await faltaDosPasos(c.env.DB, u))) error(403, 'Primero enciende la verificación en dos pasos.');
  // Se anota que la sesión sigue en uso, cuando mucho cada 10 minutos
  if (Date.now() - Date.parse(last_seen_at) > 600_000) await c.env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').bind(ahora(), await sha256Hex(token)).run();
  const agencias = new Set((fila.agencias ?? '').split(',').filter(Boolean));
  if (fila.agency_id) agencias.add(fila.agency_id);
  c.set('user', { ...u, permissions: leerPermisos(fila.permissions), agencias: [...agencias] });
  c.set('tokenHash', await sha256Hex(token));
  await next();
}

/** ¿El grupo le exige la verificación en dos pasos y todavía no la enciende? */
export async function faltaDosPasos(db: D1Database, u: { role: string; dos_pasos: boolean }): Promise<boolean> {
  if (u.dos_pasos) return false;
  const { quien } = await leerAjuste<{ quien: QuienDosPasos }>(db, 'dos_pasos', { quien: 'nadie' });
  return quien === 'todos' || (quien === 'gerencia' && (u.role === 'director' || u.role.startsWith('gerente')));
}

export function exigir(c: Context<App>, permiso: Permiso) {
  if (!c.var.user.permissions.includes(permiso)) {
    error(403, 'No tienes permiso para hacer esto. Pídele a un administrador que te lo dé.');
  }
}
