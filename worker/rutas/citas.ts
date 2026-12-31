// Citas con clientes y pruebas de manejo.
import { Hono } from 'hono';
import { telefono10 } from '../../shared/clientes';
import { administraPersonal, esLinea } from '../../shared/roles';
import type { Cita, EstadoCita } from '../../shared/tipos';
import { inicioDia, misAgencias, veClientes } from '../alcance';
import { requiereSesion } from '../auth';
import { avisar } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, error, fechaOpcional, haceTexto, hoyMexico, nuevoId, texto } from '../util';
import { seguirCliente } from './prospectos';
import { buscarCarro, etiqueta, evento, nombreAgencia, type FilaCarro } from './carros';

export const SELECT_CITA = `
  SELECT p.id, p.kind, p.car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS car_label, c.color AS car_color, c.cover_photo_id AS car_cover,
         p.agency_id, a.name AS agency_name, p.client_name, p.client_phone, p.seller_id, u.name AS seller_name, p.starts_at, p.notes, p.status,
         p.out_at, p.back_at, p.result, p.to_confirm
    FROM appointments p
    JOIN agencies a ON a.id = p.agency_id
    JOIN users u ON u.id = p.seller_id
    LEFT JOIN cars c ON c.id = p.car_id`;

export const citas = new Hono<App>();
citas.use('*', requiereSesion);
citas.use('*', async (c, next) => {
  if (!veClientes(c.var.user)) error(403, 'La agenda de clientes la ven los asesores y los gerentes.');
  await next();
});

/** Citas de un rango de días: las de mis agencias (o solo las mías), y siempre las pruebas en curso. */
citas.get('/', async (c) => {
  const u = c.var.user;
  const q = c.req.query();
  const desde = fechaOpcional(q.desde, 'Desde') ?? hoyMexico();
  const hasta = fechaOpcional(q.hasta, 'Hasta') ?? desde;
  const w = ["((p.starts_at >= ? AND p.starts_at < ?) OR p.status = 'en_prueba')"];
  const p: unknown[] = [inicioDia(desde), inicioDia(hasta, 1)];
  // Un asesor ve su agenda; la de los demás, solo los gerentes
  if (q.de === 'mias' || !administraPersonal(u)) (w.push('p.seller_id = ?'), p.push(u.id));
  else {
    const mias = await misAgencias(c.env.DB, u);
    w.push('(p.seller_id = ? OR p.agency_id IN (SELECT value FROM json_each(?)))');
    p.push(u.id, JSON.stringify(q.agencia ? mias.filter((x) => x === q.agencia) : mias));
    if (q.agencia) (w.push('p.agency_id = ?'), p.push(q.agencia));
    if (esLinea(u.area)) (w.push('(p.seller_id = ? OR c.condition IS NULL OR c.condition = ?)'), p.push(u.id, u.area));
  }
  const { results } = await c.env.DB.prepare(`${SELECT_CITA} WHERE ${w.join(' AND ')} ORDER BY p.starts_at LIMIT 500`)
    .bind(...p)
    .all<Cita>();
  return c.json(results);
});

function momento(v: unknown): string {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  if (!Number.isFinite(t)) error(400, 'Elige el día y la hora de la cita');
  if (t > Date.now() + 366 * 86_400_000) error(400, 'La cita es para dentro de más de un año. Revisa la fecha.');
  return new Date(t).toISOString();
}

async function asesor(db: D1Database, u: UsuarioSesion, pedido: string | null) {
  if (!pedido || pedido === u.id) return { id: u.id, name: u.name };
  const p = await db.prepare("SELECT id, name FROM users WHERE id = ? AND status = 'activo'").bind(pedido).first<{ id: string; name: string }>();
  if (!p) error(400, 'El asesor elegido no existe o no está activo');
  return p;
}

/** Por qué un auto no puede salir a prueba de manejo ahora. */
function motivoNoPrueba(carro: FilaCarro): string | null {
  if (carro.p_id) return `Ya anda en una prueba de manejo con ${carro.p_seller_name} desde ${haceTexto(carro.p_out_at)}.`;
  if (carro.t_id) return `Va en camino a ${carro.t_to_agency_name}. Confirma su llegada antes de sacarlo a prueba.`;
  if (carro.status === 'vendido') return 'Ya está vendido.';
  if (carro.status === 'taller') return 'Está marcado en taller.';
  if (carro.agency_kind !== 'agencia' && carro.agency_kind !== 'bodega') return `Está en ${carro.agency_name ?? 'un lugar externo'}. Las pruebas salen de una agencia.`;
  return null;
}

/** Sentencias de salir a prueba: la cita en curso y las llaves con el asesor. */
function salir(db: D1Database, cita: string, carro: FilaCarro, quien: { id: string; name: string }, u: UsuarioSesion, t: string) {
  return [
    db.prepare("UPDATE appointments SET status = 'en_prueba', license_ok = 1, out_at = ?, updated_at = ? WHERE id = ? AND status = 'agendada'").bind(t, t, cita),
    db.prepare('UPDATE cars SET key_holder_id = ?, key_place = NULL, key_at = ?, updated_at = ? WHERE id = ?').bind(quien.id, t, t, carro.id),
    evento(db, carro.id, u.id, 'cita', `Salió a prueba de manejo con ${quien.name}. Revisó la licencia del cliente.`),
  ];
}

async function enLote(db: D1Database, s: D1PreparedStatement[]) {
  try {
    await db.batch(s);
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    if (/appointments\.car_id/i.test(m)) error(409, 'Alguien se adelantó: ese carro ya salió a otra prueba de manejo.');
    if (/appointments\.seller_id/i.test(m)) error(409, 'Ese asesor ya anda en otra prueba de manejo. Registra su regreso primero.');
    throw e;
  }
}

citas.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const kind = b.kind === 'prueba' ? 'prueba' : 'visita';
  const yaSale = b.ahora === true;
  const cliente = texto(b.client_name, 120);
  if (!cliente) error(400, 'Escribe el nombre del cliente');
  const tel = texto(b.client_phone, 30);
  const carId = texto(b.car_id, 40);
  if (kind === 'prueba' && !carId) error(400, 'Elige el auto que va a probar');
  const carro = carId ? await buscarCarro(db, carId) : null;
  if (carro?.status === 'vendido') error(409, 'Ese auto ya está vendido.');
  const agencia = texto(b.agency_id, 40) ?? (carro && (carro.agency_kind === 'agencia' || carro.agency_kind === 'bodega') ? carro.agency_id : null) ?? carro?.home_agency_id ?? u.agency_id;
  if (!agencia) error(400, 'Elige en qué agencia es la cita');
  const nombreAg = await nombreAgencia(db, agencia);
  const quien = await asesor(db, u, texto(b.seller_id, 40));
  const t = ahora();
  const cuando = yaSale ? t : momento(b.starts_at);
  if (!yaSale && Date.parse(cuando) < Date.now() - 3_600_000) error(400, 'Esa hora ya pasó. Elige otra.');
  const id = nuevoId();
  const alta = db
    .prepare(
      `INSERT INTO appointments (id, kind, car_id, agency_id, client_name, client_phone, seller_id, starts_at, notes, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, kind, carId, agencia, cliente, tel, quien.id, cuando, texto(b.notes, 500), u.id, t, t);
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(cuando));
  const seguir = await seguirCliente(db, {
    nombre: cliente, tel, asesor: quien.id, carro: carId, etapa: 'cita', quien: u.id, sigue: dia,
    mensaje: yaSale ? `Salió a prueba de manejo con el ${etiqueta(carro!)}.` : `Quedó cita para el ${dia.slice(8)}/${dia.slice(5, 7)}${carro ? ` por el ${etiqueta(carro)}` : ''}.`,
  });
  if (yaSale) {
    if (kind !== 'prueba' || !carro) error(400, 'Elige el auto que va a probar');
    if (b.licencia !== true) error(400, 'Antes de prestar el auto, revisa la licencia de manejo del cliente.');
    const m = motivoNoPrueba(carro);
    if (m) error(409, m);
    await enLote(db, [alta, ...salir(db, id, carro, quien, u, t), ...seguir]);
  } else {
    await db.batch([alta, ...seguir]);
    if (quien.id !== u.id) {
      await avisar(c, [quien.id], {
        kind: 'cita',
        title: `${u.name} te agendó una cita con ${cliente}`,
        body: `${kind === 'prueba' ? 'Prueba de manejo' : 'Visita'}${carro ? ` del ${etiqueta(carro)}` : ''} en ${nombreAg}.`,
        link: `/citas?dia=${dia}`,
      });
    }
  }
  return c.json({ id }, 201);
});

async function buscarCita(c: { env: { DB: D1Database }; var: { user: UsuarioSesion } }, id: string) {
  const p = await c.env.DB.prepare('SELECT * FROM appointments WHERE id = ?')
    .bind(id)
    .first<{ id: string; kind: string; car_id: string | null; agency_id: string; seller_id: string; client_name: string; client_phone: string | null; status: EstadoCita; out_at: string | null }>();
  if (!p) error(404, 'No se encontró esa cita');
  const u = c.var.user;
  if (p.seller_id !== u.id && !(await misAgencias(c.env.DB, u)).includes(p.agency_id)) error(403, 'Esa cita es de otra agencia.');
  return p;
}

/** Cambiar fecha, asesor o notas de una cita que no ha pasado. */
citas.put('/:id', async (c) => {
  const p = await buscarCita(c, c.req.param('id'));
  if (p.status !== 'agendada') error(409, 'Esa cita ya no se puede cambiar.');
  const b = await c.req.json<Record<string, unknown>>();
  const cuando = momento(b.starts_at);
  if (Date.parse(cuando) < Date.now() - 3_600_000) error(400, 'Esa hora ya pasó. Elige otra.');
  const quien = await asesor(c.env.DB, c.var.user, texto(b.seller_id, 40) ?? p.seller_id);
  await c.env.DB.prepare('UPDATE appointments SET starts_at = ?, seller_id = ?, notes = ?, to_confirm = 0, updated_at = ? WHERE id = ?')
    .bind(cuando, quien.id, texto(b.notes, 500), ahora(), p.id)
    .run();
  if (quien.id !== p.seller_id && quien.id !== c.var.user.id) {
    await avisar(c, [quien.id], { kind: 'cita', title: `${c.var.user.name} te pasó la cita con ${p.client_name}`, link: '/citas' });
  }
  return c.json({ ok: true });
});

/** El asesor ya habló con el cliente que la pidió desde el QR: la cita queda en firme. */
citas.post('/:id/confirmar', async (c) => {
  const db = c.env.DB;
  const p = await buscarCita(c, c.req.param('id'));
  const t = ahora();
  const [r] = await db.batch([
    db.prepare("UPDATE appointments SET to_confirm = 0, updated_at = ? WHERE id = ? AND to_confirm = 1 AND status = 'agendada'").bind(t, p.id),
    db.prepare("UPDATE leads SET stage = 'cita', updated_at = ? WHERE changes() > 0 AND phone_key = ? AND seller_id = ? AND closed_at IS NULL AND stage IN ('nuevo', 'contactado')").bind(t, telefono10(p.client_phone), p.seller_id),
  ]);
  if (!r.meta.changes) error(409, 'Esa cita ya se confirmó o se canceló.');
  return c.json({ ok: true });
});

/** El cliente ya está aquí: sale a prueba. */
citas.post('/:id/salir', async (c) => {
  const u = c.var.user;
  const p = await buscarCita(c, c.req.param('id'));
  if (p.status !== 'agendada' || p.kind !== 'prueba' || !p.car_id) error(409, 'Esa prueba de manejo ya no está agendada.');
  const b = await c.req.json<Record<string, unknown>>();
  if (b.licencia !== true) error(400, 'Antes de prestar el auto, revisa la licencia de manejo del cliente.');
  const carro = await buscarCarro(c.env.DB, p.car_id);
  const m = motivoNoPrueba(carro);
  if (m) error(409, m);
  const quien = await asesor(c.env.DB, u, p.seller_id);
  await enLote(c.env.DB, salir(c.env.DB, p.id, carro, quien, u, ahora()));
  return c.json({ ok: true });
});

/** Regresó de la prueba. */
citas.post('/:id/regreso', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const p = await buscarCita(c, c.req.param('id'));
  if (p.status !== 'en_prueba') error(409, 'Esa prueba de manejo ya terminó.');
  const b = await c.req.json<Record<string, unknown>>();
  const t = ahora();
  const min = Math.max(1, Math.round((Date.now() - Date.parse(p.out_at!)) / 60_000));
  const cuanto = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
  await db.batch([
    db.prepare("UPDATE appointments SET status = 'hecha', back_at = ?, result = ?, updated_at = ? WHERE id = ? AND status = 'en_prueba'").bind(t, texto(b.result, 500), t, p.id),
    // Quien registra el regreso lo tiene enfrente: se cuenta como visto y se queda con las llaves
    db
      .prepare('UPDATE cars SET key_holder_id = ?, key_place = NULL, key_at = ?, seen_at = ?, seen_by = ?, seen_agency_id = agency_id, updated_at = ? WHERE id = ?')
      .bind(u.id, t, t, u.id, t, p.car_id),
    evento(db, p.car_id!, u.id, 'cita', `Regresó de la prueba de manejo (duró ${cuanto}).`),
  ]);
  return c.json({ ok: true });
});

/** Cerrar una cita que no fue (o ya fue) prueba en curso. */
citas.post('/:id/cerrar', async (c) => {
  const p = await buscarCita(c, c.req.param('id'));
  const b = await c.req.json<Record<string, unknown>>();
  const estado = b.status;
  if (estado !== 'hecha' && estado !== 'no_vino' && estado !== 'cancelada') error(400, 'Di qué pasó con la cita');
  if (p.status !== 'agendada') error(409, 'Esa cita ya está cerrada.');
  await c.env.DB.prepare('UPDATE appointments SET status = ?, result = ?, updated_at = ? WHERE id = ?').bind(estado, texto(b.result, 500), ahora(), p.id).run();
  return c.json({ ok: true });
});

