import { Hono } from 'hono';
import { esPermiso } from '../../shared/permisos';
import { exigir, leerPermisos, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error, texto } from '../util';

export const usuarios = new Hono<App>();
usuarios.use('*', requiereSesion);

const ESTADOS = ['pendiente', 'activo', 'desactivado', 'rechazado'];

// Directorio de personas activas (para elegir quién se lleva un carro).
usuarios.get('/directorio', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, a.name AS agency_name
       FROM users u LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE u.status = 'activo' ORDER BY u.name`,
  ).all();
  return c.json(results);
});

usuarios.get('/', async (c) => {
  exigir(c, 'usuarios.gestionar');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.phone, u.status, u.permissions, u.agency_id, a.name AS agency_name,
            u.created_at, u.last_login_at, ap.name AS approved_by_name, u.approved_at
       FROM users u
       LEFT JOIN agencies a ON a.id = u.agency_id
       LEFT JOIN users ap ON ap.id = u.approved_by
      ORDER BY CASE u.status WHEN 'pendiente' THEN 0 WHEN 'activo' THEN 1 ELSE 2 END, u.name`,
  ).all<Record<string, unknown> & { permissions: string }>();
  return c.json(results.map((u) => ({ ...u, permissions: leerPermisos(u.permissions) })));
});

usuarios.put('/:id', async (c) => {
  exigir(c, 'usuarios.gestionar');
  const id = c.req.param('id');
  const b = await c.req.json<Record<string, unknown>>();
  const actual = await c.env.DB.prepare('SELECT id, status, permissions FROM users WHERE id = ?')
    .bind(id)
    .first<{ id: string; status: string; permissions: string }>();
  if (!actual) error(404, 'No existe ese usuario');

  const status = b.status === undefined ? actual.status : String(b.status);
  if (!ESTADOS.includes(status)) error(400, 'Estado inválido');

  let permisos = leerPermisos(actual.permissions);
  if (b.permissions !== undefined) {
    if (!Array.isArray(b.permissions)) error(400, 'Permisos inválidos');
    permisos = [...new Set(b.permissions.filter(esPermiso))];
  }

  let agency: string | null | undefined;
  if (b.agency_id !== undefined) {
    agency = texto(b.agency_id, 40);
    if (agency) {
      const ok = await c.env.DB.prepare('SELECT id FROM agencies WHERE id = ?').bind(agency).first();
      if (!ok) error(400, 'La agencia no existe');
    }
  }

  // Siempre debe quedar al menos un administrador activo.
  const quedaraAdmin = status === 'activo' && permisos.includes('usuarios.gestionar');
  if (!quedaraAdmin) {
    const otros = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM users
        WHERE id != ? AND status = 'activo' AND permissions LIKE '%"usuarios.gestionar"%'`,
    )
      .bind(id)
      .first<{ n: number }>();
    if ((otros?.n ?? 0) === 0) error(409, 'Debe quedar al menos un administrador activo con permiso de gestionar usuarios');
  }

  const sentencias = [
    c.env.DB.prepare(
      `UPDATE users SET status = ?, permissions = ?,
              agency_id = COALESCE(?, agency_id),
              approved_by = CASE WHEN ? = 'activo' AND status = 'pendiente' THEN ? ELSE approved_by END,
              approved_at = CASE WHEN ? = 'activo' AND status = 'pendiente' THEN ? ELSE approved_at END
        WHERE id = ?`,
    ).bind(status, JSON.stringify(permisos), agency ?? null, status, c.var.user.id, status, ahora(), id),
  ];
  if (agency === null) {
    sentencias.push(c.env.DB.prepare('UPDATE users SET agency_id = NULL WHERE id = ?').bind(id));
  }
  if (status !== 'activo') {
    sentencias.push(c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id));
  }
  await c.env.DB.batch(sentencias);
  return c.json({ ok: true });
});
