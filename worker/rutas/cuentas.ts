import { Hono, type Context } from 'hono';
import type { SesionAbierta } from '../../shared/datos';
import { TODOS_LOS_PERMISOS } from '../../shared/permisos';
import { modulosApagados } from '../ajustes';
import {
  anotarAcceso,
  contarIntento,
  cookieFotos,
  crearSesion,
  DIAS_SIN_USO,
  equipo,
  faltaDosPasos,
  frenar,
  HASH_DE_NADIE,
  hashPassword,
  hashViejo,
  leerPermisos,
  requiereSesion,
  soltar,
  validarPassword,
  verificarPassword,
} from '../auth';
import { avisar, personalDe } from '../avisos';
import type { App } from '../tipos';
import { nuevoSecreto, revisarCodigo } from '../totp';
import { ahora, error, nuevoId, sha256Hex, texto } from '../util';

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
  const password = validarPassword(b.password, [name, email]);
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

/** Intento fallido en una cuenta que existe. */
const fallo = (db: D1Database, id: string, detalle: string, aparato: string) =>
  db
    .prepare(
      `INSERT INTO access_log (id, user_id, kind, detail, device, created_at) SELECT ?1, ?2, 'fallo', ?3, ?4, ?5
        WHERE NOT EXISTS (SELECT 1 FROM access_log WHERE user_id = ?2 AND kind = 'fallo' AND detail = ?3 AND created_at > ?6)`,
    )
    .bind(nuevoId(), id, detalle, aparato, ahora(), new Date(Date.now() - 600_000).toISOString())
    .run();

cuentas.post('/auth/entrar', async (c) => {
  const db = c.env.DB;
  const aparato = equipo(c);
  const b = await c.req.json<Record<string, unknown>>();
  const email = texto(b.email, 200)?.toLowerCase() ?? '';
  const password = typeof b.password === 'string' ? b.password : '';
  const entro = await contarIntento(c.env.DB, email, c.req.header('CF-Connecting-IP') ?? '');
  const u = await c.env.DB.prepare('SELECT id, status, password_hash, temp_until, totp_secret, totp_step, recovery_codes FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string; status: string; password_hash: string; temp_until: string | null; totp_secret: string | null; totp_step: number; recovery_codes: string | null }>();
  if (!(await verificarPassword(password, u?.password_hash ?? HASH_DE_NADIE)) || !u) {
    // El registro no se llena con quien insiste: de cada persona, uno cada 10 minutos
    if (u) await fallo(db, u.id, 'Contraseña equivocada.', aparato);
    error(401, 'Correo o contraseña incorrectos');
  }
  if (u.status === 'pendiente') error(403, 'Tu cuenta está pendiente. Un administrador debe aprobarla antes de que puedas entrar.');
  if (u.status !== 'activo') error(403, 'Tu cuenta está desactivada. Habla con un administrador.');
  if (u.temp_until && u.temp_until < ahora()) error(403, 'Esa contraseña temporal ya venció. Pídele otra a tu gerente.');
  await entro();
  if (u.totp_secret) {
    const codigo = String(b.codigo ?? '').replace(/[\s-]/g, '').toLowerCase();
    if (!codigo) return c.json({ pide_codigo: true });
    // Ya sabe la contraseña: los códigos se frenan aparte y por persona, venga de donde venga
    await frenar(db, `codigo ${u.id}`, 10, 'Demasiados códigos equivocados. Espera 15 minutos.');
    const paso = /^\d{6}$/.test(codigo) ? await revisarCodigo(u.totp_secret, codigo, u.totp_step) : null;
    let bien = false;
    if (paso !== null) bien = !!(await db.prepare('UPDATE users SET totp_step = ?1 WHERE id = ?2 AND totp_step < ?1').bind(paso, u.id).run()).meta.changes;
    else {
      const huella = await sha256Hex(codigo);
      const quedan = (JSON.parse(u.recovery_codes ?? '[]') as string[]).filter((x) => x !== huella);
      // Un código de respaldo sirve una sola vez, aunque lo manden dos veces a la vez
      bien = !!(await db.prepare('UPDATE users SET recovery_codes = ? WHERE id = ? AND instr(recovery_codes, ?) > 0').bind(JSON.stringify(quedan), u.id, `"${huella}"`).run()).meta.changes;
      if (bien) await anotarAcceso(db, u.id, 'dos_pasos', `Entró con un código de respaldo. Le quedan ${quedan.length}.`, aparato).run();
    }
    if (!bien) {
      await fallo(db, u.id, 'Código equivocado, con la contraseña correcta.', aparato);
      error(401, 'Ese código no es correcto o ya venció. Escribe el que se ve ahora.');
    }
    await soltar(db, `codigo ${u.id}`);
  }
  if (hashViejo(u.password_hash)) await db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?').bind(await hashPassword(password), u.id, u.password_hash).run();
  const antes = await db
    .prepare("SELECT COUNT(*) AS n, SUM(device = ?) AS este, MAX(CASE WHEN device = ? THEN created_at END) AS ultima FROM access_log WHERE user_id = ? AND kind IN ('entro', 'equipo')")
    .bind(aparato, aparato, u.id)
    .first<{ n: number; este: number | null; ultima: string | null }>();
  const nuevo = !!antes?.n && !antes.este;
  const token = await crearSesion(db, u.id, aparato);
  // Entrar y salir varias veces seguidas del mismo equipo se anota una sola vez
  if (!antes?.ultima || Date.now() - Date.parse(antes.ultima) > 600_000) await anotarAcceso(db, u.id, nuevo ? 'equipo' : 'entro', nuevo ? 'Entró desde un equipo nuevo.' : 'Entró a la app.', aparato).run();
  if (nuevo) await avisar(c, [u.id], { kind: 'cuentas', title: 'Entraron a tu cuenta desde otro equipo', body: `${aparato}. Si no fuiste tú, cierra esa sesión y cambia tu contraseña.`, link: '/cuenta' });
  c.header('Set-Cookie', cookieFotos(token));
  return c.json({ token });
});

cuentas.use('/auth/salir', requiereSesion);
cuentas.post('/auth/salir', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(c.var.tokenHash).run();
  c.header('Set-Cookie', cookieFotos(null));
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
  // La sesión abierta antes de proteger las fotos también las ve
  const token = /^Bearer ([0-9a-f]{64})$/.exec(c.req.header('Authorization') ?? '')?.[1];
  if (token) c.header('Set-Cookie', cookieFotos(token));
  return c.json({ ...c.var.user, falta_dos_pasos: await faltaDosPasos(c.env.DB, u), usuarios_pendientes: pendientes, apagados: await modulosApagados(c.env.DB) });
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
  const nueva = validarPassword(b.nueva, [c.var.user.name, c.var.user.email]);
  if (await verificarPassword(nueva, fila.password_hash)) error(400, 'Pon una contraseña distinta a la que tienes');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, temp_until = NULL WHERE id = ?').bind(await hashPassword(nueva), c.var.user.id),
    // Cierra las demás sesiones abiertas
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(c.var.user.id, c.var.tokenHash),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Equipos con la sesión abierta

cuentas.get('/yo/sesiones', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, device, created_at, last_seen_at, token_hash = ? AS actual FROM sessions WHERE user_id = ? AND expires_at > ? AND last_seen_at > ? ORDER BY actual DESC, last_seen_at DESC LIMIT 30')
    .bind(c.var.tokenHash, c.var.user.id, ahora(), new Date(Date.now() - DIAS_SIN_USO * 86_400_000).toISOString())
    .all<SesionAbierta>();
  return c.json(results.map((x) => ({ ...x, actual: !!x.actual })));
});

cuentas.delete('/yo/sesiones/:id', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const id = c.req.param('id');
  // «otras»: todas menos esta
  const r = id === 'otras' ? await db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(u.id, c.var.tokenHash).run() : await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id = ?').bind(u.id, id).run();
  if (r.meta.changes) await anotarAcceso(db, u.id, 'cerro', r.meta.changes === 1 ? 'Cerró su sesión en otro equipo.' : `Cerró su sesión en ${r.meta.changes} equipos.`, equipo(c)).run();
  return c.json({ ok: true, cerradas: r.meta.changes });
});

// ---------------------------------------------------------------------------
// Verificación en dos pasos

/** Pide otra vez la contraseña: que nadie la cambie con un equipo que se quedó abierto. */
async function confirmarQuienEs(c: Context<App>, password: unknown) {
  const u = c.var.user;
  await frenar(c.env.DB, `confirma ${u.id}`, 10, 'Demasiados intentos. Espera 15 minutos.');
  const f = await c.env.DB.prepare('SELECT password_hash, totp_new FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string; totp_new: string | null }>();
  if (!f || !(await verificarPassword(String(password ?? ''), f.password_hash))) error(400, 'La contraseña no es correcta');
  await soltar(c.env.DB, `confirma ${u.id}`);
  return f;
}

cuentas.post('/yo/dos-pasos', async (c) => {
  const u = c.var.user;
  if (u.dos_pasos) error(409, 'Ya la tienes encendida.');
  await confirmarQuienEs(c, (await c.req.json<Record<string, unknown>>()).password);
  const secreto = nuevoSecreto();
  await c.env.DB.prepare('UPDATE users SET totp_new = ? WHERE id = ?').bind(secreto, u.id).run();
  return c.json({ secreto });
});

cuentas.post('/yo/dos-pasos/confirmar', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  await frenar(db, `codigo ${u.id}`, 10, 'Demasiados códigos equivocados. Espera 15 minutos.');
  const f = await db.prepare('SELECT totp_new FROM users WHERE id = ? AND totp_secret IS NULL').bind(u.id).first<{ totp_new: string | null }>();
  if (!f?.totp_new) error(409, 'Empieza otra vez.');
  const paso = await revisarCodigo(f.totp_new, String(b.codigo ?? '').replace(/\s/g, ''), 0);
  if (paso === null) error(400, 'Ese código no es correcto o ya venció. Escribe el que se ve ahora.');
  const codigos = Array.from({ length: 8 }, () => `${nuevoId(4)}-${nuevoId(4)}`);
  const huellas = await Promise.all(codigos.map((x) => sha256Hex(x.replace('-', ''))));
  const [r] = await db.batch([
    db.prepare('UPDATE users SET totp_secret = totp_new, totp_new = NULL, totp_step = ?, recovery_codes = ? WHERE id = ? AND totp_new = ?').bind(paso, JSON.stringify(huellas), u.id, f.totp_new),
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(u.id, c.var.tokenHash),
    anotarAcceso(db, u.id, 'dos_pasos', 'Encendió la verificación en dos pasos.', equipo(c)),
  ]);
  if (!r.meta.changes) error(409, 'Empieza otra vez.');
  await soltar(db, `codigo ${u.id}`);
  return c.json({ codigos });
});

cuentas.post('/yo/dos-pasos/apagar', async (c) => {
  const u = c.var.user;
  await confirmarQuienEs(c, (await c.req.json<Record<string, unknown>>()).password);
  if (await faltaDosPasos(c.env.DB, { ...u, dos_pasos: false })) error(403, 'Tu grupo pide que tu puesto la tenga encendida.');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET totp_secret = NULL, totp_new = NULL, recovery_codes = NULL WHERE id = ?').bind(u.id),
    anotarAcceso(c.env.DB, u.id, 'dos_pasos', 'Apagó la verificación en dos pasos.', equipo(c)),
  ]);
  return c.json({ ok: true });
});

export { leerPermisos };
