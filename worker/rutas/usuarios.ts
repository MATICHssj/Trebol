import { Hono } from 'hono';
import { esPermiso, PERMISOS, type Permiso } from '../../shared/permisos';
import {
  administraPersonal,
  alcanceTotal,
  esDireccion,
  esLinea,
  esRol,
  lineaFinal,
  lineasQuePuedeAsignar,
  motivoNoAdministrar,
  nombreLinea,
  nombreRol,
  puedeDarPermiso,
  rolesQuePuedeAsignar,
  ROLES,
  type Linea,
  type Rol,
} from '../../shared/roles';
import { anotarAcceso, hashPassword, leerPermisos, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error, nuevoId, texto } from '../util';

export const usuarios = new Hono<App>();
usuarios.use('*', requiereSesion);

const ESTADOS = ['pendiente', 'activo', 'desactivado', 'rechazado'];

interface Persona {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: Rol;
  area: Linea | null;
  permissions: Permiso[];
  agency_id: string | null;
  agencias: string[];
}

// Orden de los puestos para la lista (del más alto al más bajo)
const ORDEN_ROL = `CASE u.role ${ROLES.map((r, i) => `WHEN '${r.clave}' THEN ${i}`).join(' ')} ELSE ${ROLES.length} END`;

async function cargarPersona(db: D1Database, id: string): Promise<Persona> {
  const f = await db
    .prepare(
      `SELECT id, name, email, phone, status, role, area, permissions, agency_id,
              (SELECT GROUP_CONCAT(agency_id) FROM user_agencies ua WHERE ua.user_id = users.id) AS agencias
         FROM users WHERE id = ?`,
    )
    .bind(id)
    .first<Omit<Persona, 'permissions' | 'agencias' | 'role' | 'area'> & { permissions: string; agencias: string | null; role: string; area: string | null }>();
  if (!f) error(404, 'No existe esa persona');
  const ags = new Set((f.agencias ?? '').split(',').filter(Boolean));
  if (f.agency_id) ags.add(f.agency_id);
  return {
    ...f,
    role: esRol(f.role) ? f.role : 'vendedor',
    area: esLinea(f.area) ? f.area : null,
    permissions: leerPermisos(f.permissions),
    agencias: [...ags],
  };
}

// Directorio de personas activas (para elegir quién se lleva un carro).
usuarios.get('/directorio', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.role, u.area, a.name AS agency_name, u.agency_id,
            (SELECT GROUP_CONCAT(agency_id) FROM user_agencies ua WHERE ua.user_id = u.id) AS agencias
       FROM users u LEFT JOIN agencies a ON a.id = u.agency_id
      WHERE u.status = 'activo' ORDER BY u.name`,
  ).all();
  return c.json(results);
});

// Todo el personal de la app. Dirección y gerentes lo ven completo; cada fila dice si quien consulta la puede cambiar.
usuarios.get('/', async (c) => {
  const yo = c.var.user;
  if (!administraPersonal(yo)) error(403, 'Solo gerentes y Dirección pueden ver el personal.');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.email, u.phone, u.status, u.role, u.area, u.permissions, u.agency_id, a.name AS agency_name,
            u.created_at, u.last_login_at, u.totp_secret IS NOT NULL AS dos_pasos, ap.name AS approved_by_name, u.approved_at,
            (SELECT GROUP_CONCAT(agency_id) FROM user_agencies ua WHERE ua.user_id = u.id) AS agencias,
            (SELECT COUNT(*) FROM car_events e WHERE e.user_id = u.id AND e.type = 'creado') AS altas,
            (SELECT COUNT(*) FROM car_events e WHERE e.user_id = u.id AND e.type = 'eliminado') AS bajas
       FROM users u
       LEFT JOIN agencies a ON a.id = u.agency_id
       LEFT JOIN users ap ON ap.id = u.approved_by
      ORDER BY CASE u.status WHEN 'pendiente' THEN 0 WHEN 'activo' THEN 1 ELSE 2 END,
               ${ORDEN_ROL}, u.name`,
  ).all<Record<string, unknown> & { permissions: string; agencias: string | null; role: string; area: string | null; status: string; id: string; agency_id: string | null }>();
  return c.json(
    results.map((u) => {
      const ags = new Set((u.agencias ?? '').split(',').filter(Boolean));
      if (u.agency_id) ags.add(u.agency_id);
      const p = { id: u.id, role: (esRol(u.role) ? u.role : 'vendedor') as Rol, area: esLinea(u.area) ? u.area : null, status: u.status, agencias: [...ags] };
      const motivo = motivoNoAdministrar(yo, p);
      return { ...u, ...p, permissions: leerPermisos(u.permissions), editable: !motivo, motivo_no: motivo };
    }),
  );
});

usuarios.get('/:id/historial', async (c) => {
  const yo = c.var.user;
  if (!administraPersonal(yo) && yo.id !== c.req.param('id')) error(403, 'No puedes ver este historial.');
  const { results } = await c.env.DB.prepare(
    `SELECT e.id, e.message, e.created_at, a.name AS actor_name
       FROM user_events e LEFT JOIN users a ON a.id = e.actor_id
      WHERE e.user_id = ? ORDER BY e.created_at DESC LIMIT 100`,
  )
    .bind(c.req.param('id'))
    .all();
  return c.json(results);
});

usuarios.put('/:id', async (c) => {
  const yo = c.var.user;
  const db = c.env.DB;
  const antes = await cargarPersona(db, c.req.param('id'));
  const motivo = motivoNoAdministrar(yo, antes);
  if (motivo) error(403, motivo);
  const direccion = esDireccion(yo);
  const todas = alcanceTotal(yo);
  const b = await c.req.json<Record<string, unknown>>();

  // Puesto: solo uno más bajo que el de quien administra (Dirección, cualquiera)
  let role: Rol = antes.role;
  if (b.role !== undefined && b.role !== antes.role) {
    if (!esRol(b.role)) error(400, 'Puesto inválido');
    if (!rolesQuePuedeAsignar(yo).some((r) => r.clave === b.role)) {
      error(403, `No puedes nombrar a nadie ${nombreRol(b.role).toLowerCase()}: solo puedes dar puestos más bajos que el tuyo.`);
    }
    role = b.role;
  }

  // Línea: la del puesto si es fija; si no, la que se elige. Un gerente de nuevos solo pone personal de nuevos (o de las dos).
  if (b.area !== undefined && b.area !== null && !esLinea(b.area)) error(400, 'Línea inválida');
  const area = lineaFinal(role, b.area === undefined ? antes.area : (b.area as Linea | null));
  if ((area !== antes.area || esLinea(yo.area)) && !direccion && !lineasQuePuedeAsignar(yo).includes(area)) {
    error(403, `Solo puedes tener a tu cargo personal de ${nombreLinea(yo.area).toLowerCase()}. Elige esa línea.`);
  }

  // Estado
  const status = b.status === undefined ? antes.status : String(b.status);
  if (!ESTADOS.includes(status)) error(400, 'Estado inválido');

  // Permisos: cada quien solo da los que tiene (y los de Dirección, solo Dirección)
  let permisos = antes.permissions;
  if (b.permissions !== undefined) {
    if (!Array.isArray(b.permissions)) error(400, 'Permisos inválidos');
    const pedidos = [...new Set(b.permissions.filter(esPermiso))];
    if (direccion) permisos = pedidos;
    else {
      const permitidos = PERMISOS.map((p) => p.clave).filter((p) => puedeDarPermiso(yo, p));
      // Lo que no puede tocar se queda como estaba
      const fuera = antes.permissions.filter((p) => !permitidos.includes(p));
      permisos = [...new Set([...fuera, ...pedidos.filter((p) => permitidos.includes(p))])];
    }
  }

  // Agencias: un gerente solo pone o quita las suyas
  let agencias = antes.agencias;
  if (b.agencias !== undefined) {
    if (!Array.isArray(b.agencias)) error(400, 'Agencias inválidas');
    const pedidas = [...new Set(b.agencias.map((x) => String(x)))];
    if (pedidas.length) {
      const { results } = await db
        .prepare(`SELECT id FROM agencies WHERE kind IN ('agencia', 'bodega', 'taller') AND id IN (${pedidas.map(() => '?').join(',')})`)
        .bind(...pedidas)
        .all<{ id: string }>();
      if (results.length !== pedidas.length) error(400, 'Alguna agencia no existe');
    }
    agencias = todas
      ? pedidas
      : [...new Set([...antes.agencias.filter((a) => !yo.agencias.includes(a)), ...pedidas.filter((a) => yo.agencias.includes(a))])];
  }
  if (!todas && !agencias.some((a) => yo.agencias.includes(a)) && (b.role !== undefined || b.permissions !== undefined || b.status !== undefined || b.area !== undefined)) {
    error(403, 'Esa persona no está en ninguna de tus agencias. Agrégala a una de tus agencias para administrarla.');
  }
  let principal = b.agency_id === undefined ? antes.agency_id : texto(b.agency_id, 40);
  if (principal && !agencias.includes(principal)) principal = null;
  if (!principal) principal = agencias[0] ?? null;

  // Siempre debe quedar alguien de Dirección activo.
  const esDir = (r: string, st: string, ps: Permiso[]) => r === 'director' && st === 'activo' && ps.includes('usuarios.gestionar');
  if (esDir(antes.role, antes.status, antes.permissions) && !esDir(role, status, permisos)) {
    const otros = await db
      .prepare(`SELECT COUNT(*) AS n FROM users WHERE id != ? AND role = 'director' AND status = 'activo' AND permissions LIKE '%"usuarios.gestionar"%'`)
      .bind(antes.id)
      .first<{ n: number }>();
    if ((otros?.n ?? 0) === 0) error(409, 'Debe quedar al menos una persona de Dirección activa con permiso para administrar todo el personal.');
  }

  // Qué cambió, para el historial
  const nombreAg = async (ids: string[]) => {
    if (!ids.length) return [];
    const { results } = await db.prepare(`SELECT name FROM agencies WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<{ name: string }>();
    return results.map((r) => r.name);
  };
  const cambios: string[] = [];
  if (antes.status === 'pendiente' && status === 'activo') cambios.push(`Aprobó la cuenta como ${nombreRol(role)}${area && !rolFijaLinea(role) ? ` de ${nombreLinea(area).toLowerCase()}` : ''}`);
  else if (status !== antes.status) {
    cambios.push(status === 'activo' ? 'Reactivó la cuenta' : status === 'desactivado' ? 'Desactivó la cuenta' : status === 'rechazado' ? 'Rechazó la solicitud' : 'Dejó la cuenta pendiente');
  }
  if (role !== antes.role && !(antes.status === 'pendiente' && status === 'activo')) cambios.push(`Cambió el puesto: ${nombreRol(antes.role)} → ${nombreRol(role)}`);
  if (area !== antes.area && !(rolFijaLinea(role) && role !== antes.role)) cambios.push(`Línea: ${nombreLinea(antes.area)} → ${nombreLinea(area)}`);
  const agregadas = await nombreAg(agencias.filter((a) => !antes.agencias.includes(a)));
  const quitadas = await nombreAg(antes.agencias.filter((a) => !agencias.includes(a)));
  if (agregadas.length) cambios.push(`Lo agregó a ${agregadas.join(', ')}`);
  if (quitadas.length) cambios.push(`Lo quitó de ${quitadas.join(', ')}`);
  const nombreP = (k: Permiso) => PERMISOS.find((p) => p.clave === k)?.nombre ?? k;
  const mas = permisos.filter((p) => !antes.permissions.includes(p)).map(nombreP);
  const menos = antes.permissions.filter((p) => !permisos.includes(p)).map(nombreP);
  if (mas.length || menos.length) cambios.push(`Permisos: ${[...mas.map((p) => `+${p}`), ...menos.map((p) => `−${p}`)].join(', ')}`);
  if (!cambios.length && principal === antes.agency_id) return c.json({ ok: true, sinCambios: true });

  const t = ahora();
  await db.batch([
    db
      .prepare(
        `UPDATE users SET status = ?, role = ?, area = ?, permissions = ?, agency_id = ?,
                approved_by = CASE WHEN ? = 'activo' AND status = 'pendiente' THEN ? ELSE approved_by END,
                approved_at = CASE WHEN ? = 'activo' AND status = 'pendiente' THEN ? ELSE approved_at END
          WHERE id = ?`,
      )
      .bind(status, role, area, JSON.stringify(permisos), principal, status, yo.id, status, t, antes.id),
    db.prepare('DELETE FROM user_agencies WHERE user_id = ?').bind(antes.id),
    ...agencias.map((a) => db.prepare('INSERT INTO user_agencies (user_id, agency_id) VALUES (?, ?)').bind(antes.id, a)),
    ...(status !== 'activo' ? [db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(antes.id)] : []),
    ...(cambios.length
      ? [db.prepare('INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), antes.id, yo.id, `${cambios.join('. ')}.`, t)]
      : []),
  ]);
  return c.json({ ok: true });
});

/** Olvidó su contraseña: quien lo administra le da una temporal que solo sirve para poner otra. Se muestra una sola vez. */
usuarios.post('/:id/contrasena', async (c) => {
  const yo = c.var.user;
  const db = c.env.DB;
  const p = await cargarPersona(db, c.req.param('id'));
  if (p.id === yo.id) error(400, 'La tuya se cambia en «Mi cuenta».');
  const motivo = motivoNoAdministrar(yo, p);
  if (motivo) error(403, motivo);
  if (!alcanceTotal(yo) && !p.agencias.some((a) => yo.agencias.includes(a))) error(403, 'Esa persona no está en ninguna de tus agencias.');
  if (p.status !== 'activo') error(409, 'Esa cuenta no está activa.');
  const temporal = `${nuevoId(4)}-${nuevoId(4)}-${nuevoId(4)}`;
  await db.batch([
    db.prepare('UPDATE users SET password_hash = ?, temp_until = ? WHERE id = ?').bind(await hashPassword(temporal), new Date(Date.now() + 86_400_000).toISOString(), p.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(p.id),
    db.prepare('INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), p.id, yo.id, 'Le dio una contraseña temporal.', ahora()),
  ]);
  return c.json({ temporal });
});

/** Perdió el celular con sus códigos: quien lo administra le apaga la verificación en dos pasos. */
usuarios.post('/:id/quitar-dos-pasos', async (c) => {
  const yo = c.var.user;
  const db = c.env.DB;
  const p = await cargarPersona(db, c.req.param('id'));
  if (p.id === yo.id) error(400, 'La tuya se apaga en «Mi cuenta».');
  const motivo = motivoNoAdministrar(yo, p);
  if (motivo) error(403, motivo);
  if (!alcanceTotal(yo) && !p.agencias.some((a) => yo.agencias.includes(a))) error(403, 'Esa persona no está en ninguna de tus agencias.');
  await db.batch([
    db.prepare('UPDATE users SET totp_secret = NULL, totp_new = NULL, recovery_codes = NULL WHERE id = ?').bind(p.id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(p.id),
    db.prepare('INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), p.id, yo.id, 'Le apagó la verificación en dos pasos.', ahora()),
    anotarAcceso(db, p.id, 'dos_pasos', `${yo.name} le apagó la verificación en dos pasos.`),
  ]);
  return c.json({ ok: true });
});

/** El puesto trae su línea fija (gerente de nuevos o de seminuevos): no hace falta anotarla aparte en el historial. */
function rolFijaLinea(r: Rol) {
  return ROLES.find((x) => x.clave === r)?.linea !== undefined;
}
