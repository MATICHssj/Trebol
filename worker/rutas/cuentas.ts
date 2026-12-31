import { Hono } from 'hono';
import { TODOS_LOS_PERMISOS } from '../../shared/permisos';
import { modulosApagados } from '../ajustes';
import { contarIntento, crearSesion, hashPassword, leerPermisos, requiereSesion, validarPassword, verificarPassword } from '../auth';
import { avisar, personalDe } from '../avisos';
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
  const { results } = await c.env.DB.prepare("SELECT id, name FROM agencies WHERE active = 1 AND kind IN ('agencia', 'bodega', 'taller') ORDER BY (kind = 'taller'), name").all();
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

  const id = nuevoId();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, name, email, phone, password_hash, status, permissions, agency_id, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      name,
      email,
      phone,
      await hashPassword(password),
      primera ? 'activo' : 'pendiente',
      JSON.stringify(primera ? TODOS_LOS_PERMISOS : []),
      agency,
      primera ? 'director' : 'vendedor',
      ahora(),
    ),
    // La agencia que eligió al registrarse: su gerente es quien aprueba la cuenta.
    ...(agency ? [c.env.DB.prepare('INSERT INTO user_agencies (user_id, agency_id) VALUES (?, ?)').bind(id, agency)] : []),
  ]);

  if (!primera) {
    // A su gerente; si la agencia no tiene, o no eligió, a Dirección
    let quienes = await personalDe(c.env.DB, agency, 'usuarios.agencia');
    if (!quienes.length) {
      const { results } = await c.env.DB.prepare("SELECT id FROM users WHERE status = 'activo' AND role IN ('director', 'gerente_general')").all<{ id: string }>();
      quienes = results.map((r) => r.id);
    }
    await avisar(c, quienes, { kind: 'cuentas', title: `${name} pide que aprueben su cuenta`, body: 'Revisa que trabaje contigo antes de aprobarla.', link: '/personal' });
  }

  return c.json({ status: primera ? 'activo' : 'pendiente' }, 201);
});

cuentas.post('/auth/entrar', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const email = texto(b.email, 200)?.toLowerCase() ?? '';
  const password = typeof b.password === 'string' ? b.password : '';
  const entro = await contarIntento(c.env.DB, email, c.req.header('CF-Connecting-IP') ?? '');
  const u = await c.env.DB.prepare('SELECT id, status, password_hash, temp_until FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; status: string; password_hash: string; temp_until: string | null }>();
  if (!u || !(await verificarPassword(password, u.password_hash))) error(401, 'Correo o contraseña incorrectos');
  if (u.status === 'pendiente') error(403, 'Tu cuenta está pendiente. Un administrador debe aprobarla antes de que puedas entrar.');
  if (u.status !== 'activo') error(403, 'Tu cuenta está desactivada. Habla con un administrador.');
  if (u.temp_until && u.temp_until < ahora()) error(403, 'Esa contraseña temporal ya venció. Pídele otra a tu gerente.');
  await entro();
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
  const u = c.var.user;
  // Dirección ve todas las solicitudes; un gerente, las de sus agencias (o sin agencia).
  let pendientes = 0;
  if (u.permissions.includes('usuarios.gestionar')) {
    pendientes = (await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'pendiente'").first<{ n: number }>())?.n ?? 0;
  } else if (u.permissions.includes('usuarios.agencia') && u.agencias.length) {
    pendientes =
      (
        await c.env.DB.prepare(
          `SELECT COUNT(*) AS n FROM users p WHERE p.status = 'pendiente'
             AND (NOT EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = p.id)
                  OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = p.id AND x.agency_id IN (${u.agencias.map(() => '?').join(',')})))`,
        )
          .bind(...u.agencias)
          .first<{ n: number }>()
      )?.n ?? 0;
  }
  return c.json({ ...c.var.user, usuarios_pendientes: pendientes, apagados: await modulosApagados(c.env.DB) });
});

cuentas.put('/yo', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe tu nombre');
  const agency = await agenciaValida(c.env.DB, b.agency_id);
  // Solo puede elegir como principal una de las agencias a las que ya pertenece.
  if (agency && c.var.user.agencias.length && !c.var.user.agencias.includes(agency)) {
    error(403, 'Solo puedes elegir una de tus agencias. Pídele a tu gerente que te agregue a otra.');
  }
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
  // Con contraseña temporal acaba de escribirla para entrar: no se le pide otra vez
  if (!fila || (!c.var.user.temp_until && !(await verificarPassword(String(b.actual ?? ''), fila.password_hash)))) {
    error(400, 'La contraseña actual no es correcta');
  }
  const nueva = validarPassword(b.nueva);
  if (await verificarPassword(nueva, fila.password_hash)) error(400, 'Pon una contraseña distinta a la que tienes');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, temp_until = NULL WHERE id = ?').bind(await hashPassword(nueva), c.var.user.id),
    // Cierra las demás sesiones abiertas
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(c.var.user.id, c.var.tokenHash),
  ]);
  return c.json({ ok: true });
});

export { leerPermisos };
