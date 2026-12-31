// Lo que se lleva de cada auto además de su ficha: papeles, gastos, entrega al cliente, lugar y llaves.
// Se monta sobre /carros (ya con sesión).
import { Hono } from 'hono';
import { DIAS_AVISO_PAPEL, ENTREGA, esEstadoPapel, GASTOS, nombreGasto, PAPELES, papelesDe } from '../../shared/operacion';
import { motivoNoLinea } from '../../shared/reglas';
import { administraPersonal, alcanceTotal, esLinea } from '../../shared/roles';
import type { Entrega, Expediente, Gasto, Papel, PapelPorArreglar } from '../../shared/tipos';
import { misAgencias, veClientes } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, entero, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';
import { buscarCarro, etiqueta, evento, exigirLinea, type FilaCarro } from './carros';
import { SELECT_CITA } from './citas';
import { aOrden, SELECT_ORDEN } from './taller';

/** null = puede ver costos de este auto; texto = por qué no. */
export function motivoNoCostos(u: UsuarioSesion, c: { condition: string; home_agency_id: string | null }): string | null {
  if (!u.permissions.includes('costos.ver')) return 'Los costos solo los ve quien tiene el permiso «Costos y ganancia».';
  const l = motivoNoLinea(u, c.condition, 'ver los costos de');
  if (l) return l;
  if (alcanceTotal(u) || (c.home_agency_id && u.agencias.includes(c.home_agency_id))) return null;
  return 'Solo ves los costos de los autos de tus agencias.';
}

const leerItems = (s: string | null): Entrega['items'] => {
  try {
    return s ? (JSON.parse(s) as Entrega['items']) : {};
  } catch {
    return {};
  }
};

export function montarOperacion(carros: Hono<App>) {
  carros.get('/:id/expediente', async (c) => {
    const db = c.env.DB;
    const u = c.var.user;
    const id = c.req.param('id');
    const carro = await buscarCarro(db, id);
    const clientes = veClientes(u);
    const mias = clientes ? await misAgencias(db, u) : [];
    const costos = !motivoNoCostos(u, carro);
    const nada = db.prepare('SELECT 1 WHERE 0');
    const [papeles, ordenes, entrega, citas, cotizaciones, costo, gastos, etapa] = await db.batch<Record<string, unknown>>([
      db
        .prepare('SELECT p.kind, p.status, p.expires_on, p.note, p.updated_at, u.name AS updated_by_name FROM car_papers p LEFT JOIN users u ON u.id = p.updated_by WHERE p.car_id = ?')
        .bind(id),
      db.prepare(`${SELECT_ORDEN} WHERE o.car_id = ? ORDER BY (o.status = 'abierta') DESC, o.created_at DESC LIMIT 20`).bind(id),
      clientes
        ? db
            .prepare(
              'SELECT d.scheduled_on, d.items, d.signature, d.signed_name, d.signed_at, d.delivered_at, u.name AS delivered_by_name FROM deliveries d LEFT JOIN users u ON u.id = d.delivered_by WHERE d.car_id = ?',
            )
            .bind(id)
        : nada,
      clientes ? db.prepare(`${SELECT_CITA} WHERE p.car_id = ? ORDER BY (p.status IN ('agendada', 'en_prueba')) DESC, p.starts_at DESC LIMIT 8`).bind(id) : nada,
      clientes
        ? db
            .prepare(
              `SELECT q.id, q.client_name, q.price, q.down, q.months, q.monthly, q.valid_until, u.name AS seller_name, q.created_at
                 FROM quotes q LEFT JOIN users u ON u.id = q.created_by WHERE q.car_id = ? ORDER BY q.created_at DESC LIMIT 10`,
            )
            .bind(id)
        : nada,
      costos ? db.prepare('SELECT cost FROM cars WHERE id = ?').bind(id) : nada,
      costos
        ? db
            .prepare(
              `SELECT g.id, g.kind, g.description, g.amount, g.spent_on, u.name AS created_by_name
                 FROM expenses g LEFT JOIN users u ON u.id = g.created_by WHERE g.car_id = ? ORDER BY g.spent_on DESC, g.created_at DESC`,
            )
            .bind(id)
        : nada,
      db.prepare('SELECT c.ready_at, s.stage, s.entered_at FROM cars c LEFT JOIN prep_steps s ON s.car_id = c.id AND s.left_at IS NULL WHERE c.id = ?').bind(id),
    ]);
    const p = etapa.results[0] as { ready_at: string | null; stage: string | null; entered_at: string };
    const e = entrega.results[0];
    const r: Expediente = {
      etapa: p.stage ? { stage: p.stage, entered_at: p.entered_at } : null,
      listo_desde: p.ready_at,
      papeles: papeles.results as unknown as Papel[],
      ordenes: ordenes.results.map((o) => aOrden(o, u)),
      entrega: e ? { ...(e as unknown as Entrega), items: leerItems(e.items as string) } : null,
      // El teléfono del cliente es de quien lo atiende y de su agencia
      citas: (citas.results as unknown as Expediente['citas']).map((x) => (x.seller_id === u.id || mias.includes(x.agency_id) ? x : { ...x, client_phone: null })),
      cotizaciones: cotizaciones.results as unknown as Expediente['cotizaciones'],
      costos: costos ? { cost: (costo.results[0]?.cost as number | null) ?? null, gastos: gastos.results as unknown as Gasto[] } : null,
    };
    return c.json(r);
  });

  // ------------------------------------------------------------------ Papeles
  carros.put('/:id/papeles/:kind', async (c) => {
    exigir(c, 'carros.editar');
    const db = c.env.DB;
    const id = c.req.param('id');
    const carro = await buscarCarro(db, id);
    exigirLinea(c, carro.condition, 'anotar los papeles de');
    const papel = PAPELES.find((p) => p.clave === c.req.param('kind'));
    if (!papel) error(400, 'Ese papel no está en la lista');
    const b = await c.req.json<Record<string, unknown>>();
    if (!esEstadoPapel(b.status)) error(400, 'Elige si el papel está, falta, está en trámite o no aplica');
    const vence = papel.vence && b.status === 'si' ? fechaOpcional(b.expires_on, 'Vence') : null;
    const nota = texto(b.note, 200);
    const COMO = { si: 'lo tenemos', falta: 'falta', tramite: 'en trámite', no_aplica: 'no aplica' } as const;
    await db.batch([
      db
        .prepare(
          `INSERT INTO car_papers (car_id, kind, status, expires_on, note, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(car_id, kind) DO UPDATE SET status = excluded.status, expires_on = excluded.expires_on, note = excluded.note,
             updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        )
        .bind(id, papel.clave, b.status, vence, nota, c.var.user.id, ahora()),
      evento(db, id, c.var.user.id, 'papeles', `${papel.nombre}: ${COMO[b.status]}${vence ? `, vence el ${vence.slice(8)}/${vence.slice(5, 7)}/${vence.slice(0, 4)}` : ''}.${nota ? ` Nota: ${nota}` : ''}`),
    ]);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------ Costo y gastos (nunca se escriben montos en el historial, que lo ve todo el personal)
  const conCostos = async (c: { env: { DB: D1Database }; var: { user: UsuarioSesion } }, id: string): Promise<FilaCarro> => {
    const carro = await buscarCarro(c.env.DB, id);
    const m = motivoNoCostos(c.var.user, carro);
    if (m) error(403, m);
    return carro;
  };

  carros.put('/:id/costo', async (c) => {
    const id = c.req.param('id');
    await conCostos(c, id);
    const b = await c.req.json<Record<string, unknown>>();
    const costo = entero(b.cost, 'El costo', 0, 100_000_000);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE cars SET cost = ? WHERE id = ?').bind(costo, id),
      evento(c.env.DB, id, c.var.user.id, 'gasto', costo === null ? 'Quitó el costo de compra.' : 'Anotó el costo de compra.'),
    ]);
    return c.json({ ok: true });
  });

  carros.post('/:id/gastos', async (c) => {
    const id = c.req.param('id');
    await conCostos(c, id);
    const b = await c.req.json<Record<string, unknown>>();
    const kind = String(b.kind ?? '');
    if (!GASTOS.some((g) => g.clave === kind)) error(400, 'Elige qué tipo de gasto es');
    const monto = entero(b.amount, 'El monto', 1, 10_000_000);
    if (monto === null) error(400, 'Escribe cuánto fue');
    const dia = fechaOpcional(b.spent_on, 'Fecha') ?? hoyMexico();
    if (dia > hoyMexico()) error(400, 'La fecha del gasto todavía no llega.');
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO expenses (id, car_id, kind, description, amount, spent_on, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(
        nuevoId(), id, kind, texto(b.description, 200), monto, dia, c.var.user.id, ahora(),
      ),
      evento(c.env.DB, id, c.var.user.id, 'gasto', `Anotó un gasto: ${nombreGasto(kind).toLowerCase()}.`),
    ]);
    return c.json({ ok: true }, 201);
  });

  carros.delete('/:id/gastos/:gasto', async (c) => {
    const id = c.req.param('id');
    await conCostos(c, id);
    const g = await c.env.DB.prepare('SELECT kind FROM expenses WHERE id = ? AND car_id = ?').bind(c.req.param('gasto'), id).first<{ kind: string }>();
    if (!g) error(404, 'Ese gasto ya no está');
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(c.req.param('gasto')),
      evento(c.env.DB, id, c.var.user.id, 'gasto', `Quitó un gasto: ${nombreGasto(g.kind).toLowerCase()}.`),
    ]);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------ Lugar en el patio y llaves
  const puedeUbicar = (u: UsuarioSesion) => (['carros.mover', 'carros.vender', 'carros.editar'] as const).some((p) => u.permissions.includes(p));

  carros.put('/:id/lugar', async (c) => {
    if (!puedeUbicar(c.var.user)) error(403, 'No tienes permiso para mover carros.');
    const id = c.req.param('id');
    const carro = await buscarCarro(c.env.DB, id);
    if (carro.t_id) error(409, 'El carro va en camino. Anota su lugar cuando llegue.');
    if (carro.delivered_at) error(409, 'Este carro ya se entregó a su dueño.');
    const b = await c.req.json<Record<string, unknown>>();
    const lugar = texto(b.spot, 40);
    if (lugar === carro.spot) return c.json({ ok: true, sinCambios: true });
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE cars SET spot = ?, updated_at = ? WHERE id = ?').bind(lugar, ahora(), id),
      evento(c.env.DB, id, c.var.user.id, 'llaves', lugar ? `Lo estacionó en ${lugar}.` : `Quitó el lugar donde estaba (${carro.spot}).`),
    ]);
    return c.json({ ok: true });
  });

  /** Las llaves las tiene una persona (user_id) o están guardadas en un lugar (place). */
  carros.post('/:id/llaves', async (c) => {
    const u = c.var.user;
    if (!puedeUbicar(u)) error(403, 'No tienes permiso para mover carros.');
    const db = c.env.DB;
    const id = c.req.param('id');
    const carro = await buscarCarro(db, id);
    if (carro.delivered_at) error(409, 'Este carro ya se entregó a su dueño.');
    if (carro.t_id) error(409, `Las llaves van con ${carro.t_driver_name ?? 'quien lo lleva'}. Confirma la llegada primero.`);
    const b = await c.req.json<Record<string, unknown>>();
    const persona = texto(b.user_id, 40);
    const lugar = persona ? null : texto(b.place, 60);
    if (!persona && !lugar) error(400, 'Di quién tiene las llaves o dónde quedaron');
    let nombre = u.name;
    if (persona && persona !== u.id) {
      const p = await db.prepare("SELECT name FROM users WHERE id = ? AND status = 'activo'").bind(persona).first<{ name: string }>();
      if (!p) error(400, 'La persona elegida no existe o no está activa');
      nombre = p.name;
    }
    const mensaje = lugar ? `Dejó las llaves en ${lugar}.` : persona === u.id ? 'Tomó las llaves.' : `Le dio las llaves a ${nombre}.`;
    await db.batch([
      db.prepare('UPDATE cars SET key_holder_id = ?, key_place = ?, key_at = ? WHERE id = ?').bind(persona, lugar, ahora(), id),
      evento(db, id, u.id, 'llaves', mensaje),
    ]);
    return c.json({ ok: true });
  });

  // ------------------------------------------------------------------ Entrega al cliente
  const paraEntregar = async (c: { env: { DB: D1Database }; var: { user: UsuarioSesion } }, id: string) => {
    if (!c.var.user.permissions.includes('carros.vender')) error(403, 'La entrega la prepara quien puede vender.');
    const carro = await buscarCarro(c.env.DB, id);
    if (carro.status !== 'vendido') error(409, 'Este carro todavía no está vendido.');
    await c.env.DB.prepare('INSERT OR IGNORE INTO deliveries (car_id, updated_at) VALUES (?, ?)').bind(id, ahora()).run();
    const d = await c.env.DB.prepare('SELECT items, scheduled_on, signature, signed_name, delivered_at FROM deliveries WHERE car_id = ?')
      .bind(id)
      .first<{ items: string; scheduled_on: string | null; signature: string | null; signed_name: string | null; delivered_at: string | null }>();
    return { carro, entrega: { ...d!, items: leerItems(d!.items) } };
  };

  /** Marcar o desmarcar un punto, o cambiar la fecha acordada. */
  carros.put('/:id/entrega', async (c) => {
    const id = c.req.param('id');
    const { entrega } = await paraEntregar(c, id);
    if (entrega.delivered_at) error(409, 'Este carro ya se entregó.');
    const b = await c.req.json<Record<string, unknown>>();
    const db = c.env.DB;
    const t = ahora();
    if (b.punto !== undefined) {
      const punto = ENTREGA.find((x) => x.clave === b.punto);
      if (!punto) error(400, 'Ese punto no está en la lista');
      // Solo se toca ese punto: si dos personas marcan a la vez, no se pisan
      const marcar =
        b.listo === true
          ? db.prepare("UPDATE deliveries SET items = json_set(items, '$.' || ?, json(?)), updated_at = ? WHERE car_id = ?").bind(punto.clave, JSON.stringify({ by: c.var.user.name, at: t }), t, id)
          : db.prepare("UPDATE deliveries SET items = json_remove(items, '$.' || ?), updated_at = ? WHERE car_id = ?").bind(punto.clave, t, id);
      await marcar.run();
    }
    if (b.scheduled_on !== undefined) {
      const dia = fechaOpcional(b.scheduled_on, 'Fecha de entrega');
      await db.batch([
        db.prepare('UPDATE deliveries SET scheduled_on = ?, updated_at = ? WHERE car_id = ?').bind(dia, t, id),
        evento(db, id, c.var.user.id, 'entrega', dia ? `Quedó de entregarse el ${dia.slice(8)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}.` : 'Quitó la fecha de entrega.'),
      ]);
    }
    return c.json({ ok: true });
  });

  /** Entregar: todo listo y firmado por el cliente. */
  carros.post('/:id/entrega', async (c) => {
    const id = c.req.param('id');
    const { carro, entrega } = await paraEntregar(c, id);
    if (entrega.delivered_at) error(409, 'Este carro ya se entregó.');
    if (carro.t_id) error(409, 'El carro va en camino. Confirma su llegada antes de entregarlo.');
    const falta = ENTREGA.filter((x) => !entrega.items[x.clave]);
    if (falta.length) error(409, `Todavía falta: ${falta.map((x) => x.nombre.toLowerCase()).join(', ')}.`);
    const b = await c.req.json<Record<string, unknown>>();
    const nombre = texto(b.nombre, 120);
    if (!nombre) error(400, 'Escribe el nombre de quien recibe el carro');
    const firma = typeof b.firma === 'string' ? b.firma : '';
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firma)) error(400, 'Falta la firma de quien recibe');
    if (firma.length > 200_000) error(413, 'La firma es demasiado grande. Bórrala y vuelve a firmar.');
    const t = ahora();
    await c.env.DB.batch([
      c.env.DB
        .prepare('UPDATE deliveries SET signature = ?, signed_name = ?, signed_at = ?, delivered_at = ?, delivered_by = ?, updated_at = ? WHERE car_id = ?')
        .bind(firma, nombre, t, t, c.var.user.id, t, id),
      c.env.DB.prepare('UPDATE cars SET delivered_at = ?, spot = NULL, key_holder_id = NULL, key_place = NULL, key_at = ?, updated_at = ? WHERE id = ?').bind(t, t, t, id),
      evento(c.env.DB, id, c.var.user.id, 'entrega', `Entregó el carro a ${nombre}, con su firma de recibido.`),
    ]);
    return c.json({ ok: true });
  });

  /** Se marcó entregado por error. */
  carros.delete('/:id/entrega', async (c) => {
    const id = c.req.param('id');
    const carro = await buscarCarro(c.env.DB, id);
    if (!administraPersonal(c.var.user)) error(403, 'Una entrega solo la deshace un gerente.');
    if (!carro.delivered_at) error(409, 'Este carro no se ha entregado.');
    const t = ahora();
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE deliveries SET signature = NULL, signed_name = NULL, signed_at = NULL, delivered_at = NULL, delivered_by = NULL, updated_at = ? WHERE car_id = ?').bind(t, id),
      c.env.DB.prepare('UPDATE cars SET delivered_at = NULL, updated_at = ? WHERE id = ?').bind(t, id),
      evento(c.env.DB, id, c.var.user.id, 'entrega', 'Deshizo la entrega: el carro sigue en la agencia.'),
    ]);
    return c.json({ ok: true });
  });
}

// Papeles que faltan o vencen pronto, en los autos de mis agencias
export const papeles = new Hono<App>();
papeles.use('*', requiereSesion);
papeles.get('/', async (c) => {
  exigir(c, 'carros.editar');
  const u = c.var.user;
  const linea = esLinea(u.area) ? u.area : null;
  const mias = await misAgencias(c.env.DB, u);
  const agencia = c.req.query('agencia');
  const limite = new Date(Date.parse(`${hoyMexico()}T12:00:00Z`) + DIAS_AVISO_PAPEL * 86_400_000).toISOString().slice(0, 10);
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.brand, c.model, c.year, c.version, c.color, c.condition, c.stock_number, c.cover_photo_id, a.name AS agency_name,
            p.kind, p.status, p.expires_on, p.note
       FROM car_papers p JOIN cars c ON c.id = p.car_id AND c.deleted_at IS NULL AND c.delivered_at IS NULL LEFT JOIN agencies a ON a.id = c.home_agency_id
      WHERE c.home_agency_id IN (SELECT value FROM json_each(?)) ${linea ? 'AND c.condition = ?' : ''}
        AND (p.status IN ('falta', 'tramite') OR (p.status = 'si' AND p.expires_on <= ?))
      ORDER BY (p.expires_on IS NULL), p.expires_on, c.brand, c.model LIMIT 1000`,
  )
    .bind(JSON.stringify(agencia ? mias.filter((x) => x === agencia) : mias), ...(linea ? [linea] : []), limite)
    .all<PapelPorArreglar & { brand: string; model: string; year: number | null }>();
  return c.json(results.filter((r) => papelesDe(r.condition).some((p) => p.clave === r.kind)).map((r) => ({ ...r, car_label: etiqueta(r) })));
});
