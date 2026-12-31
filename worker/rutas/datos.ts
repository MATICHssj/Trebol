// Datos de clientes (buscarlos y borrarlos cuando lo piden), respaldo de toda la copia y primeros pasos. Solo Dirección y gerencia general.
import { Hono } from 'hono';
import { DIAS_PLAZO, PLAZOS, type EspacioFotos, type SesionAbierta } from '../../shared/datos';
import { PRIVACIDAD_INICIAL, privacidadLista, telefono10, type AjustesPrivacidad } from '../../shared/clientes';
import { alcanceTotal, esDireccion } from '../../shared/roles';
import { normalizar } from '../../shared/texto';
import { guardarAjuste, leerAjuste } from '../ajustes';
import { anotarAcceso, DIAS_SIN_USO, equipo, requiereSesion } from '../auth';
import { BORRADO, borrarVencido, leerBorrado, porBorrar } from '../borrado';
import { borrarArchivos } from '../fotos';
import type { App } from '../tipos';
import { ahora, entero, error, nuevoId, texto } from '../util';

export const datos = new Hono<App>();
datos.use('*', requiereSesion);
datos.use('*', async (c, next) => {
  if (!alcanceTotal(c.var.user)) error(403, 'Esto lo hace Dirección o el gerente general.');
  await next();
});

const hecho = (db: D1Database, quien: string, m: string) => db.prepare('INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), quien, quien, m, ahora());

// ---------------------------------------------------------------------------
// Datos de un cliente

const LABEL = "c.brand || ' ' || c.model || COALESCE(' ' || c.year, '')";
interface Registro {
  tipo: string;
  id: string;
  nombre: string;
  tel: string | null;
  detalle: string | null;
  fecha: string;
  estado: string | null;
}
// «no» explica por qué algo se conserva
const FUENTES: { tipo: string; sql: string; no?: (r: Registro) => string | null }[] = [
  { tipo: 'seguimiento', sql: "SELECT l.id, l.client_name AS nombre, l.client_phone AS tel, l.want AS detalle, l.created_at AS fecha, l.stage AS estado FROM leads l" },
  { tipo: 'cita', sql: `SELECT p.id, p.client_name AS nombre, p.client_phone AS tel, ${LABEL} AS detalle, p.starts_at AS fecha, p.status AS estado FROM appointments p LEFT JOIN cars c ON c.id = p.car_id`, no: (r) => (r.estado === 'en_prueba' ? 'Anda en una prueba de manejo ahora.' : null) },
  { tipo: 'cotizacion', sql: `SELECT q.id, q.client_name AS nombre, q.client_phone AS tel, ${LABEL} AS detalle, q.created_at AS fecha, NULL AS estado FROM quotes q LEFT JOIN cars c ON c.id = q.car_id` },
  { tipo: 'avaluo', sql: "SELECT v.id, v.client_name AS nombre, v.client_phone AS tel, v.brand || ' ' || v.model AS detalle, v.created_at AS fecha, v.status AS estado FROM appraisals v", no: (r) => (r.estado === 'rechazado' ? null : r.estado === 'aceptado' ? 'Es la compra de un auto: hay que conservarla.' : 'El avalúo sigue abierto. Ciérralo primero.') },
  { tipo: 'auto', sql: `SELECT c.id, c.reserved_for AS nombre, NULL AS tel, ${LABEL} AS detalle, COALESCE(c.sold_at, c.updated_at) AS fecha, c.status AS estado FROM cars c WHERE c.reserved_for IS NOT NULL`, no: (r) => (r.estado === 'vendido' ? 'Es una venta: hay que conservarla.' : 'Tiene un auto apartado. Libéralo primero.') },
];

datos.get('/clientes', async (c) => {
  const q = texto(c.req.query('q'), 120) ?? '';
  const tel = telefono10(q);
  const nombre = normalizar(q);
  if (!tel && nombre.length < 3) error(400, 'Escribe el teléfono completo o al menos 3 letras del nombre');
  const filas = await c.env.DB.batch<Registro>(FUENTES.map((f) => c.env.DB.prepare(f.sql)));
  const lista = FUENTES.flatMap((f, i) =>
    filas[i].results
      .filter((r) => r.nombre !== BORRADO && (tel ? telefono10(r.tel) === tel : normalizar(r.nombre).includes(nombre)))
      .map((r) => ({ ...r, tipo: f.tipo, conserva: f.no?.(r) ?? null })),
  );
  return c.json(lista.sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 200));
});

datos.post('/clientes/borrar', async (c) => {
  const db = c.env.DB;
  const b = await c.req.json<{ registros?: unknown }>();
  if (!Array.isArray(b.registros) || !b.registros.length || b.registros.length > 200) error(400, 'Elige qué se borra');
  const s: D1PreparedStatement[] = [];
  const nombres = new Set<string>();
  const archivos: string[] = [];
  let n = 0;
  for (const x of b.registros as { tipo?: unknown; id?: unknown }[]) {
    const f = FUENTES.find((y) => y.tipo === x?.tipo);
    if (!f || typeof x.id !== 'string') error(400, 'Registro inválido');
    const r = await db.prepare(`SELECT * FROM (${f.sql}) WHERE id = ?`).bind(x.id).first<Registro>();
    if (!r) error(404, 'Uno de esos registros ya no existe. Busca otra vez.');
    const no = f.no?.(r);
    if (no) error(409, `${r.nombre}: ${no}`);
    nombres.add(r.nombre);
    n++;
    if (f.tipo === 'seguimiento') {
      s.push(db.prepare('DELETE FROM lead_notes WHERE lead_id = ?').bind(r.id), db.prepare('DELETE FROM notices WHERE link = ?').bind(`/prospectos/${r.id}`), db.prepare('DELETE FROM leads WHERE id = ?').bind(r.id));
    } else if (f.tipo === 'cita') {
      s.push(db.prepare("UPDATE appointments SET client_name = ?, client_phone = NULL, notes = NULL, result = NULL, status = CASE WHEN status = 'agendada' THEN 'cancelada' ELSE status END WHERE id = ? AND status != 'en_prueba'").bind(BORRADO, r.id));
    } else if (f.tipo === 'cotizacion') {
      s.push(db.prepare('UPDATE quotes SET client_name = ?, client_phone = NULL WHERE id = ?').bind(BORRADO, r.id));
    } else if (f.tipo === 'avaluo') {
      const { results } = await db.prepare('SELECT id FROM appraisal_photos WHERE appraisal_id = ? AND r2 = 1').bind(r.id).all<{ id: string }>();
      archivos.push(...results.map((y) => y.id));
      s.push(
        db.prepare('DELETE FROM appraisal_photos WHERE appraisal_id = ?').bind(r.id),
        db.prepare('UPDATE appraisals SET client_name = ?, client_phone = NULL, plates = NULL, vin = NULL, notes = NULL, close_notes = NULL WHERE id = ?').bind(BORRADO, r.id),
      );
    }
  }
  // Su nombre también sale en los avisos y en los apartados que se liberaron. Solo con nombre y apellido, para no tocar a otra persona.
  for (const nombre of nombres) {
    if (!/\S\s+\S/.test(nombre)) continue;
    s.push(
      db.prepare("DELETE FROM notices WHERE instr(title || ' ' || COALESCE(body, ''), ?) > 0").bind(nombre),
      db
        .prepare(
          `UPDATE car_events SET message = replace(message, ?1, 'un cliente') WHERE type = 'venta' AND instr(message, ?1) > 0
             AND NOT EXISTS (SELECT 1 FROM cars c WHERE c.id = car_events.car_id AND c.reserved_for = ?1)`,
        )
        .bind(nombre),
    );
  }
  // En el registro queda que se hizo y cuántos, no de quién eran
  s.push(hecho(db, c.var.user.id, `Borró los datos de un cliente que lo pidió (${n} ${n === 1 ? 'registro' : 'registros'}).`));
  await db.batch(s);
  await borrarArchivos(c.env, archivos);
  return c.json({ ok: true, borrados: n });
});

// ---------------------------------------------------------------------------
// Respaldo: todo lo escrito, tabla por tabla. Sin contraseñas, sesiones ni los archivos de las fotos.

const TABLAS: Record<string, string> = {
  agencies: '*', cars: '*', movements: '*', car_events: '*', reports: '*', user_agencies: '*', user_events: '*', counts: '*', count_items: '*', agency_events: '*',
  car_papers: '*', work_orders: '*', expenses: '*', deliveries: '*', appointments: '*', quotes: '*', appraisals: '*', guards: '*', settings: '*', prep_steps: '*',
  gate_checks: '*', searches: '*', leads: '*', lead_notes: '*', damages: '*', car_requests: '*', commissions: '*', month_closes: '*', access_log: '*',
  users: 'id, name, email, phone, status, permissions, agency_id, role, area, created_at, approved_by, approved_at, last_login_at, sales_goal',
  photos: 'id, car_id, mime, size, created_by, created_at',
  plate_photos: 'id, car_id, mime, size, created_by, created_at',
};
const POR_PAGINA = 1000;

datos.use('/respaldo', async (c, next) => {
  if (!esDireccion(c.var.user)) error(403, 'El respaldo completo solo lo baja Dirección.');
  await next();
});
datos.get('/respaldo', async (c) => {
  const db = c.env.DB;
  const tabla = c.req.query('tabla');
  if (!tabla) {
    await db.batch([hecho(db, c.var.user.id, 'Bajó un respaldo completo de la app.'), anotarAcceso(db, c.var.user.id, 'bajo', 'Bajó un respaldo completo.', equipo(c))]);
    return c.json({ tablas: Object.keys(TABLAS) });
  }
  if (!Object.hasOwn(TABLAS, tabla)) error(404, 'No existe esa tabla');
  const desde = entero(c.req.query('desde'), 'Desde', 0, 1e15) ?? 0;
  const { results } = await db.prepare(`SELECT rowid AS _n, ${TABLAS[tabla]} FROM ${tabla} WHERE rowid > ? ORDER BY rowid LIMIT ${POR_PAGINA}`).bind(desde).all<Record<string, unknown>>();
  const sigue = results.length === POR_PAGINA ? (results.at(-1)!._n as number) : null;
  return c.json({ filas: results.map(({ _n, ...f }) => f), sigue });
});

// ---------------------------------------------------------------------------
// Fotos: cuánto ocupan, cuánto se guardan y qué toca borrar

datos.get('/fotos', async (c) => {
  const db = c.env.DB;
  const de = (nombre: string, t: string, mini = '') => db.prepare(`SELECT ? AS nombre, COUNT(*) AS n, COALESCE(SUM(size${mini}), 0) AS bytes FROM ${t}`).bind(nombre);
  const borrado = await leerBorrado(db);
  const [autos, placas, golpes, avaluos, f] = await db.batch<Record<string, unknown>>([
    de('Autos', 'photos', ' + mini_size'),
    de('Placas', 'plate_photos'),
    de('Golpes', 'damage_photos'),
    de('Avalúos', 'appraisal_photos'),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM cars WHERE delivered_at >= ? AND status = 'vendido' AND deleted_at IS NULL) AS entregados_90,
                (SELECT COUNT(*) FROM cars WHERE status != 'vendido' AND deleted_at IS NULL) AS inventario`,
      )
      .bind(new Date(Date.now() - 90 * 86_400_000).toISOString()),
  ]);
  return c.json({
    grupos: [autos, placas, golpes, avaluos].map((x) => x.results[0]) as EspacioFotos['grupos'],
    ...(f.results[0] as { entregados_90: number; inventario: number }),
    en_archivos: !!c.env.FOTOS,
    borrado,
    por_borrar: await porBorrar(db, borrado),
    puede_borrar: esDireccion(c.var.user),
  } satisfies EspacioFotos);
});

datos.put('/borrado', async (c) => {
  if (!esDireccion(c.var.user)) error(403, 'Los plazos los cambia Dirección.');
  const db = c.env.DB;
  const b = await c.req.json<{ plazos?: Record<string, unknown>; auto?: unknown }>();
  const antes = await leerBorrado(db);
  const plazos = { ...antes.plazos };
  for (const p of PLAZOS) {
    const d = Number(b.plazos?.[p.clave] ?? plazos[p.clave]);
    if (!DIAS_PLAZO.includes(d) || d < p.min) error(400, `Ese plazo no se puede poner en «${p.nombre}»`);
    plazos[p.clave] = d;
  }
  // Con otro plazo el aviso anterior ya no vale: se avisa otra vez y corren de nuevo los días
  await db.batch([
    guardarAjuste(db, 'borrado', { plazos, auto: !!b.auto, aviso_at: null }, c.var.user.id),
    anotarAcceso(db, c.var.user.id, 'ajuste', `Cambió cuánto se guardan los datos. Borrado automático: ${b.auto ? 'encendido' : 'apagado'}.`, equipo(c)),
  ]);
  return c.json({ ok: true });
});

datos.post('/borrar-vencido', async (c) => {
  if (!esDireccion(c.var.user)) error(403, 'Esto lo borra Dirección.');
  const db = c.env.DB;
  const b = await c.req.json<{ fotos?: unknown; clientes?: unknown }>();
  const a = await leerBorrado(db);
  const g = await porBorrar(db, a);
  const n = (si: boolean) => g.filter((x) => (x.clave === 'clientes') === si).reduce((s, x) => s + x.n, 0);
  if (n(false) !== b.fotos || n(true) !== b.clientes) error(409, 'La lista cambió. Revísala otra vez antes de borrar.');
  return c.json(await borrarVencido(c.env, a, Date.now(), c.var.user.id));
});

// ---------------------------------------------------------------------------
// Accesos: quién entró, desde dónde, y a quién le falta la verificación en dos pasos

datos.get('/accesos', async (c) => {
  const db = c.env.DB;
  const vivo = new Date(Date.now() - DIAS_SIN_USO * 86_400_000).toISOString();
  const [eventos, sesiones, gente] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT x.id, x.kind, x.detail, x.device, x.created_at, x.user_id, u.name FROM access_log x LEFT JOIN users u ON u.id = x.user_id ORDER BY x.created_at DESC, x.rowid DESC LIMIT 60'),
    db
      .prepare(
        `SELECT s.id, s.device, s.created_at, s.last_seen_at, s.user_id, u.name, s.token_hash = ? AS actual FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.expires_at > ? AND s.last_seen_at > ? ORDER BY s.last_seen_at DESC LIMIT 200`,
      )
      .bind(c.var.tokenHash, ahora(), vivo),
    db.prepare("SELECT id, name, role, totp_secret IS NOT NULL AS dos FROM users WHERE status = 'activo' ORDER BY name"),
  ]);
  const { quien } = await leerAjuste(db, 'dos_pasos', { quien: 'nadie' });
  return c.json({
    eventos: eventos.results,
    sesiones: (sesiones.results as unknown as SesionAbierta[]).map((x) => ({ ...x, actual: !!x.actual })),
    exige: quien,
    gente: gente.results.map((x) => ({ ...x, dos: !!x.dos })),
    puede_exigir: esDireccion(c.var.user),
  });
});

datos.delete('/sesiones/:id', async (c) => {
  const db = c.env.DB;
  const s = await db.prepare('SELECT s.user_id, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?').bind(c.req.param('id')).first<{ user_id: string; name: string; role: string }>();
  if (!s) error(404, 'Esa sesión ya está cerrada.');
  if (s.role === 'director' && !esDireccion(c.var.user)) error(403, 'La sesión de Dirección la cierra Dirección.');
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE id = ?').bind(c.req.param('id')),
    anotarAcceso(db, c.var.user.id, 'cerro', `Cerró la sesión de ${s.name}.`, equipo(c)),
  ]);
  return c.json({ ok: true });
});

datos.put('/dos-pasos', async (c) => {
  const u = c.var.user;
  if (!esDireccion(u)) error(403, 'Esto lo decide Dirección.');
  const { quien } = await c.req.json<{ quien?: unknown }>();
  if (quien !== 'nadie' && quien !== 'gerencia' && quien !== 'todos') error(400, 'Elige a quién se le pide');
  if (quien !== 'nadie' && !u.dos_pasos) error(409, 'Primero enciéndela en tu cuenta, para que sepas cómo funciona.');
  await c.env.DB.batch([
    guardarAjuste(c.env.DB, 'dos_pasos', { quien }, u.id),
    anotarAcceso(c.env.DB, u.id, 'ajuste', { nadie: 'La verificación en dos pasos ya no es obligatoria.', gerencia: 'Pidió la verificación en dos pasos a los gerentes.', todos: 'Pidió la verificación en dos pasos a todos.' }[quien], equipo(c)),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Primeros pasos: qué falta para estrenar la app

datos.get('/arranque', async (c) => {
  const db = c.env.DB;
  const f = (await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM agencies WHERE active = 1 AND kind = 'agencia') AS agencias,
              (SELECT COUNT(*) FROM agencies WHERE active = 1 AND kind = 'agencia' AND lat IS NULL) AS sin_mapa,
              (SELECT COUNT(*) FROM users WHERE status = 'activo') AS personas,
              (SELECT COUNT(*) FROM users WHERE status = 'activo' AND role LIKE 'gerente%') AS gerentes,
              (SELECT COUNT(*) FROM cars WHERE deleted_at IS NULL) AS autos,
              (SELECT COUNT(*) FROM counts) AS conteos,
              (SELECT COUNT(*) FROM movements WHERE status = 'entregado') AS traslados,
              (SELECT COUNT(*) FROM searches WHERE with_app = 0) AS medidas`,
    )
    .first<Record<string, number>>())!;
  return c.json({ ...f, privacidad: privacidadLista(await leerAjuste<AjustesPrivacidad>(db, 'privacidad', PRIVACIDAD_INICIAL)) });
});
