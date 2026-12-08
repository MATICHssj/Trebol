import { Hono } from 'hono';
import { TODOS_LOS_PERMISOS } from '../../shared/permisos';
import { crearSesion, hashPassword, leerPermisos, requiereSesion, validarPassword, verificarPassword } from '../auth';
import type { App } from '../tipos';
import { ahora, error, nuevoId, texto } from '../util';

export const cuentas = new Hono<App>();

function validarEmail(v: unknown): string {
  const e = texto(v, 200)?.toLowerCase();
  if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) error(400, 'Escribe un correo válido');
  return e;
}

async function agenciaValida(db: D1Database, id: unknown): Promise<string | null> {
  const a = texto(id, 40);
  if (!a) return null;
  const ok = await db.prepare('SELECT id FROM agencies WHERE id = ? AND active = 1').bind(a).first();
  if (!ok) error(400, 'La agencia elegida no existe');
  return a;
}

// Lista pública de agencias para el formulario de registro.
cuentas.get('/auth/agencias', async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id, name FROM agencies WHERE active = 1 AND kind IN ('agencia', 'bodega') ORDER BY name").all();
  return c.json(results);
});

cuentas.post('/auth/registro', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe tu nombre');
  const email = validarEmail(b.email);
  const password = validarPassword(b.password);
  const phone = texto(b.phone, 40);
  const agency = await agenciaValida(c.env.DB, b.agency_id);

  const existe = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existe) error(409, 'Ya existe una cuenta con ese correo');

  // La primera cuenta del sistema queda como administrador.
  const hay = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  const primera = (hay?.n ?? 0) === 0;

  await c.env.DB.prepare(
    `INSERT INTO users (id, name, email, phone, password_hash, status, permissions, agency_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      nuevoId(),
      name,
      email,
      phone,
      await hashPassword(password),
      primera ? 'activo' : 'pendiente',
      JSON.stringify(primera ? TODOS_LOS_PERMISOS : []),
      agency,
      ahora(),
    )
    .run();

  return c.json({ status: primera ? 'activo' : 'pendiente' }, 201);
});

cuentas.post('/auth/entrar', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const email = texto(b.email, 200)?.toLowerCase() ?? '';
  const password = typeof b.password === 'string' ? b.password : '';
  const u = await c.env.DB.prepare('SELECT id, status, password_hash FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; status: string; password_hash: string }>();
  if (!u || !(await verificarPassword(password, u.password_hash))) error(401, 'Correo o contraseña incorrectos');
  if (u.status === 'pendiente') error(403, 'Tu cuenta está pendiente. Un administrador debe aprobarla antes de que puedas entrar.');
  if (u.status !== 'activo') error(403, 'Tu cuenta está desactivada. Habla con un administrador.');
  const token = await crearSesion(c.env.DB, u.id);
  return c.json({ token });
});

cuentas.use('/auth/salir', requiereSesion);
cuentas.post('/auth/salir', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(c.var.tokenHash).run();
  return c.json({ ok: true });
});

cuentas.use('/yo', requiereSesion);
cuentas.use('/yo/*', requiereSesion);

cuentas.get('/yo', async (c) => {
  const pendientes = c.var.user.permissions.includes('usuarios.gestionar')
    ? ((await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'pendiente'").first<{ n: number }>())?.n ?? 0)
    : 0;
  return c.json({ ...c.var.user, usuarios_pendientes: pendientes });
});

cuentas.put('/yo', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe tu nombre');
  const agency = await agenciaValida(c.env.DB, b.agency_id);
  await c.env.DB.prepare('UPDATE users SET name = ?, phone = ?, agency_id = ? WHERE id = ?')
    .bind(name, texto(b.phone, 40), agency, c.var.user.id)
    .run();
  return c.json({ ok: true });
});

cuentas.post('/yo/password', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const fila = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(c.var.user.id)
    .first<{ password_hash: string }>();
  if (!fila || !(await verificarPassword(String(b.actual ?? ''), fila.password_hash))) {
    error(400, 'La contraseña actual no es correcta');
  }
  const nueva = validarPassword(b.nueva);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(nueva), c.var.user.id),
    // Cierra las demás sesiones abiertas
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(c.var.user.id, c.var.tokenHash),
  ]);
  return c.json({ ok: true });
});

export { leerPermisos };
