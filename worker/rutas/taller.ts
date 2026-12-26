// Órdenes de taller: qué se le hace a cada auto, dónde, cuánto cuesta y para cuándo.
import { Hono } from 'hono';
import { motivoNoLinea } from '../../shared/reglas';
import type { OrdenTaller } from '../../shared/tipos';
import { misAgencias } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import { avisar } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, entero, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';
import { buscarCarro, etiqueta, evento, exigirLinea } from './carros';

export const SELECT_ORDEN = `
  SELECT o.id, o.car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS car_label, c.color AS car_color, c.plates AS car_plates,
         c.stock_number AS car_stock, c.cover_photo_id AS car_cover, c.condition AS car_condition,
         COALESCE(ta.name, o.shop_name, 'Taller') AS shop, o.agency_id, o.work, o.estimate, o.final_cost, o.promised_on, o.status,
         u.name AS created_by_name, o.created_at, cu.name AS closed_by_name, o.closed_at, o.close_notes
    FROM work_orders o
    JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL
    LEFT JOIN agencies ta ON ta.id = o.agency_id
    LEFT JOIN users u ON u.id = o.created_by
    LEFT JOIN users cu ON cu.id = o.closed_by`;

/** Los montos solo los ve quien manda autos al taller o ve costos. */
export function aOrden(f: Record<string, unknown>, u: UsuarioSesion): OrdenTaller {
  const ve = u.permissions.includes('carros.editar') || u.permissions.includes('costos.ver');
  const o = f as unknown as OrdenTaller;
  return ve ? o : { ...o, estimate: null, final_cost: null };
}

export const taller = new Hono<App>();
taller.use('*', requiereSesion);

taller.get('/', async (c) => {
  const u = c.var.user;
  const q = c.req.query();
  const w = [q.estado === 'cerradas' ? "o.status != 'abierta'" : "o.status = 'abierta'"];
  const p: unknown[] = [];
  const mias = await misAgencias(c.env.DB, u);
  w.push('c.home_agency_id IN (SELECT value FROM json_each(?))');
  p.push(JSON.stringify(q.agencia ? mias.filter((x) => x === q.agencia) : mias));
  const { results } = await c.env.DB.prepare(
    `${SELECT_ORDEN} WHERE ${w.join(' AND ')} ORDER BY ${q.estado === 'cerradas' ? 'o.closed_at DESC' : '(o.promised_on IS NULL), o.promised_on, o.created_at'} LIMIT 300`,
  )
    .bind(...p)
    .all();
  return c.json(results.map((o) => aOrden(o, u)));
});

function campos(b: Record<string, unknown>) {
  const work = texto(b.work, 600);
  if (!work) error(400, 'Escribe qué se le va a hacer');
  const agencia = texto(b.agency_id, 40);
  const nombre = agencia ? null : texto(b.shop_name, 120);
  if (!agencia && !nombre) error(400, 'Elige o escribe el taller');
  return { work, agencia, nombre, estimate: entero(b.estimate, 'El presupuesto', 0, 10_000_000), promised: fechaOpcional(b.promised_on, 'Prometido para') };
}

async function nombreTaller(db: D1Database, f: { agencia: string | null; nombre: string | null }): Promise<string> {
  if (!f.agencia) return f.nombre!;
  const a = await db.prepare('SELECT name FROM agencies WHERE id = ? AND active = 1').bind(f.agencia).first<{ name: string }>();
  if (!a) error(400, 'El taller elegido no existe o está desactivado');
  return a.name;
}

const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

taller.post('/', async (c) => {
  exigir(c, 'carros.editar');
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const carro = await buscarCarro(db, texto(b.car_id, 40) ?? '');
  exigirLinea(c, carro.condition, 'mandar al taller');
  if (carro.delivered_at) error(409, 'Este carro ya se entregó a su dueño.');
  const f = campos(b);
  if (f.promised && f.promised < hoyMexico()) error(400, 'La fecha prometida ya pasó.');
  const nombre = await nombreTaller(db, f);
  const id = nuevoId();
  const t = ahora();
  const marcar = b.en_taller === true && carro.status === 'disponible';
  await db.batch([
    db
      .prepare('INSERT INTO work_orders (id, car_id, agency_id, shop_name, work, estimate, promised_on, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, carro.id, f.agencia, f.nombre, f.work, f.estimate, f.promised, u.id, t),
    ...(marcar ? [db.prepare("UPDATE cars SET status = 'taller', updated_at = ? WHERE id = ? AND status = 'disponible'").bind(t, carro.id)] : []),
    evento(db, carro.id, u.id, 'taller', `Abrió una orden en ${nombre}: ${f.work}${f.promised ? ` Prometido para el ${corta(f.promised)}.` : ''}${marcar ? ' Quedó marcado en taller.' : ''}`),
  ]);
  return c.json({ id }, 201);
});

async function buscarOrden(db: D1Database, id: string) {
  const o = await db
    .prepare('SELECT o.*, c.brand, c.model, c.year, c.condition, c.status AS car_status FROM work_orders o JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL WHERE o.id = ?')
    .bind(id)
    .first<{ id: string; car_id: string; status: string; created_by: string; promised_on: string | null; brand: string; model: string; year: number | null; condition: string; car_status: string }>();
  if (!o) error(404, 'No se encontró esa orden');
  if (o.status !== 'abierta') error(409, 'Esa orden ya está cerrada.');
  return o;
}

taller.put('/:id', async (c) => {
  exigir(c, 'carros.editar');
  const db = c.env.DB;
  const o = await buscarOrden(db, c.req.param('id'));
  exigirLinea(c, o.condition, 'cambiar las órdenes de');
  const f = campos(await c.req.json<Record<string, unknown>>());
  const nombre = await nombreTaller(db, f);
  await db.batch([
    db.prepare('UPDATE work_orders SET agency_id = ?, shop_name = ?, work = ?, estimate = ?, promised_on = ? WHERE id = ?').bind(f.agencia, f.nombre, f.work, f.estimate, f.promised, o.id),
    ...(f.promised !== o.promised_on
      ? [evento(db, o.car_id, c.var.user.id, 'taller', f.promised ? `${nombre} ahora lo promete para el ${corta(f.promised)}.` : `Quitó la fecha prometida de ${nombre}.`)]
      : []),
  ]);
  return c.json({ ok: true });
});

/** Terminada (con lo que costó, que pasa a los gastos del auto) o cancelada. */
taller.post('/:id/cerrar', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const edita = u.permissions.includes('carros.editar');
  if (!edita && !u.permissions.includes('carros.mover')) error(403, 'No tienes permiso para cerrar órdenes de taller.');
  const o = await buscarOrden(db, c.req.param('id'));
  const b = await c.req.json<Record<string, unknown>>();
  const cancelada = b.status === 'cancelada';
  // Quien no es de su línea puede decir que ya quedó, pero no poner montos ni cancelar
  const deSuLinea = edita && !motivoNoLinea(u, o.condition);
  if (cancelada && !deSuLinea) error(403, 'Solo quien edita estos autos puede cancelar la orden.');
  const costo = deSuLinea && !cancelada ? entero(b.final_cost, 'El costo', 0, 10_000_000) : null;
  const notas = texto(b.notes, 300);
  const t = ahora();
  const otra = await db.prepare("SELECT 1 AS x FROM work_orders WHERE car_id = ? AND status = 'abierta' AND id != ? LIMIT 1").bind(o.car_id, o.id).first();
  const liberar = b.disponible === true && o.car_status === 'taller' && !otra;
  await db.batch([
    db
      .prepare("UPDATE work_orders SET status = ?, final_cost = ?, closed_by = ?, closed_at = ?, close_notes = ? WHERE id = ? AND status = 'abierta'")
      .bind(cancelada ? 'cancelada' : 'terminada', costo, u.id, t, notas, o.id),
    ...(costo
      ? [
          db
            .prepare(
              `INSERT INTO expenses (id, car_id, kind, description, amount, spent_on, order_id, created_by, created_at) SELECT ?, car_id, 'taller', substr(work, 1, 200), ?, ?, id, ?, ? FROM work_orders WHERE id = ?
                        AND NOT EXISTS (SELECT 1 FROM expenses WHERE order_id = work_orders.id)`,
            )
            .bind(nuevoId(), costo, hoyMexico(), u.id, t, o.id),
        ]
      : []),
    ...(liberar ? [db.prepare("UPDATE cars SET status = 'disponible', updated_at = ? WHERE id = ? AND status = 'taller'").bind(t, o.car_id)] : []),
    evento(db, o.car_id, u.id, 'taller', `${cancelada ? 'Canceló la orden de taller.' : 'El taller terminó el trabajo.'}${liberar ? ' Vuelve a estar disponible.' : ''}${notas ? ` Nota: ${notas}` : ''}`),
  ]);
  if (o.created_by !== u.id) {
    await avisar(c, [o.created_by], {
      kind: 'taller',
      title: `${cancelada ? 'Se canceló la orden' : 'Ya quedó en el taller'}: ${etiqueta(o)}`,
      body: `Lo registró ${u.name}.${notas ? ` ${notas}` : ''}`,
      link: `/carros/${o.car_id}`,
    });
  }
  return c.json({ ok: true });
});
