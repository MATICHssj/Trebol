// Reporte de ventas: lo vendido en un periodo, de las agencias y la línea de quien consulta.
import { Hono } from 'hono';
import { PARTES_REPORTE, TIPOS_COMISION, type ReglaComision } from '../../shared/comisiones';
import { administraPersonal, esLinea } from '../../shared/roles';
import type { CierreMes } from '../../shared/datos';
import type { Venta } from '../../shared/tipos';
import { guardarAjuste, leerAjuste } from '../ajustes';
import { aCargo, inicioDia } from '../alcance';
import { anotarAcceso, equipo, exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, entero, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';
import { etiqueta } from './carros';

export const ventas = new Hono<App>();
ventas.use('*', requiereSesion);

ventas.get('/', async (c) => {
  exigir(c, 'ventas.reporte');
  const u = c.var.user;
  const q = c.req.query();
  const hoy = hoyMexico();
  const desde = fechaOpcional(q.desde, 'Desde') ?? `${hoy.slice(0, 7)}-01`;
  const hasta = fechaOpcional(q.hasta, 'Hasta') ?? hoy;
  const linea = esLinea(u.area) ? u.area : esLinea(q.linea) ? q.linea : null;
  const mias = await aCargo(c.env.DB, u);
  const costos = u.permissions.includes('costos.ver');
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.brand, c.model, c.year, c.version, c.color, c.condition, c.stock_number, c.home_agency_id AS agency_id, a.name AS agency_name,
            c.sold_by AS seller_id, u.name AS seller_name, u.area AS seller_area, c.reserved_for AS client, c.sold_at, c.sold_price, c.created_at, c.cost,
            (SELECT SUM(g.amount) FROM expenses g WHERE g.car_id = c.id) AS gastos
       FROM cars c LEFT JOIN agencies a ON a.id = c.home_agency_id LEFT JOIN users u ON u.id = c.sold_by
      WHERE c.status = 'vendido' AND c.deleted_at IS NULL AND c.sold_at >= ? AND c.sold_at < ?
        AND c.home_agency_id IN (SELECT value FROM json_each(?)) ${linea ? 'AND c.condition = ?' : ''}
      ORDER BY c.sold_at DESC LIMIT 3000`,
  )
    .bind(inicioDia(desde), inicioDia(hasta, 1), JSON.stringify(q.agencia ? mias.filter((x) => x === q.agencia) : mias), ...(linea ? [linea] : []))
    .all<Venta & { brand: string; model: string; year: number | null; created_at: string }>();
  // Las reglas de comisión de esas agencias y lo que cada quien quitó de su reporte
  const reglas = await c.env.DB.prepare(
    `SELECT r.agency_id, r.condition, r.seller_id, s.name AS seller_name, r.kind, r.value, r.bonus_cars, r.bonus_amount FROM commissions r LEFT JOIN users s ON s.id = r.seller_id
      WHERE r.agency_id IN (SELECT value FROM json_each(?)) ${linea ? 'AND r.condition = ?' : ''} ORDER BY s.name`,
  )
    .bind(JSON.stringify(mias), ...(linea ? [linea] : []))
    .all<ReglaComision>();
  const vista = await leerAjuste<{ ocultos: string[] }>(c.env.DB, `reporte:${u.id}`, { ocultos: [] });
  return c.json({
    desde,
    hasta,
    ve_costos: costos,
    puede_comision: administraPersonal(u),
    reglas: reglas.results,
    ocultos: vista.ocultos,
    ventas: results.map(({ brand, model, year, created_at, ...v }) => ({
      ...v,
      label: etiqueta({ brand, model, year }),
      dias: Math.max(0, Math.round((Date.parse(v.sold_at) - Date.parse(created_at)) / 86_400_000)),
      cost: costos ? v.cost : null,
      gastos: costos ? (v.gastos ?? 0) : null,
    })),
  });
});

/** Los meses ya cerrados, y la hoja de uno: cada gerente recibe solo lo de sus agencias y su línea. */
ventas.get('/cierres', async (c) => {
  exigir(c, 'ventas.reporte');
  const { results } = await c.env.DB.prepare('SELECT month AS mes, created_at AS hecho_at FROM month_closes ORDER BY month DESC LIMIT 24').all();
  return c.json(results);
});

ventas.get('/cierres/:mes', async (c) => {
  exigir(c, 'ventas.reporte');
  const u = c.var.user;
  const f = await c.env.DB.prepare('SELECT data FROM month_closes WHERE month = ?').bind(c.req.param('mes')).first<{ data: string }>();
  if (!f) error(404, 'Ese mes todavía no se cierra');
  const todo = JSON.parse(f.data) as CierreMes;
  const mias = new Set(await aCargo(c.env.DB, u));
  const costos = u.permissions.includes('costos.ver');
  const linea = esLinea(u.area) ? u.area : null;
  const toca = (x: { agency_id: string | null; condition: string }) => mias.has(x.agency_id ?? '') && (!linea || x.condition === linea);
  await anotarAcceso(c.env.DB, u.id, 'bajo', `Bajó la hoja de ${todo.mes}.`, equipo(c)).run();
  return c.json({
    ...todo,
    agencias: todo.agencias.filter((a) => mias.has(a.id)),
    ventas: todo.ventas.filter(toca).map((v) => (costos ? v : { ...v, cost: null, gastos: null })),
    reglas: todo.reglas.filter(toca),
    inventario: todo.inventario?.filter(toca) ?? null,
    taller: todo.taller.filter(toca).map((t) => (costos ? t : { ...t, costo: null })),
    ve_costos: costos,
  } satisfies CierreMes);
});

/** Qué partes y columnas quiere ver esta persona en su reporte. */
ventas.put('/vista', async (c) => {
  exigir(c, 'ventas.reporte');
  const b = await c.req.json<Record<string, unknown>>();
  if (!Array.isArray(b.ocultos)) error(400, 'Faltan las partes del reporte');
  const pedidos = b.ocultos as unknown[];
  await guardarAjuste(c.env.DB, `reporte:${c.var.user.id}`, { ocultos: PARTES_REPORTE.map((x) => x.clave).filter((k) => pedidos.includes(k)) }, c.var.user.id).run();
  return c.json({ ok: true });
});

/** Pone, cambia o quita (kind vacío) la comisión de una o varias agencias, para todos o para una persona. */
ventas.put('/comision', async (c) => {
  exigir(c, 'ventas.reporte');
  const db = c.env.DB;
  const u = c.var.user;
  if (!administraPersonal(u)) error(403, 'Las comisiones las pone un gerente.');
  const b = await c.req.json<Record<string, unknown>>();
  const cond = b.condition;
  if (!esLinea(cond)) error(400, 'Elige nuevos o seminuevos');
  if (esLinea(u.area) && u.area !== cond) error(403, `Solo pones las comisiones de ${u.area === 'nuevo' ? 'nuevos' : 'seminuevos'}.`);
  const mias = await aCargo(db, u);
  const agencias = [...new Set(Array.isArray(b.agencias) ? b.agencias.map(String) : [])];
  if (!agencias.length) error(400, 'Elige la agencia');
  if (agencias.some((a) => !mias.includes(a))) error(403, 'Esa agencia no está a tu cargo.');
  const quien = texto(b.seller_id, 40) ?? '';
  const persona = quien ? await db.prepare("SELECT name FROM users WHERE id = ? AND status = 'activo'").bind(quien).first<{ name: string }>() : null;
  if (quien && !persona) error(400, 'Esa persona ya no tiene cuenta activa');
  const quita = !b.kind;
  const tipo = TIPOS_COMISION.find((x) => x.valor === b.kind);
  if (!quita && !tipo) error(400, 'Elige cómo se calcula');
  if (tipo?.valor === 'ganancia' && !u.permissions.includes('costos.ver')) error(403, 'Para calcular sobre la ganancia necesitas ver los costos.');
  const valor = Number(String(b.value ?? '').replace(',', '.'));
  const tope = tipo?.valor === 'fijo' ? 1_000_000 : 100;
  if (!quita && (!Number.isFinite(valor) || valor <= 0 || valor > tope)) error(400, tipo!.valor === 'fijo' ? 'Escribe cuántos pesos por auto' : 'El porcentaje debe ser mayor que 0 y hasta 100');
  const bonoAutos = quita ? null : entero(b.bonus_cars, 'Los autos para el bono', 1, 500) || null;
  const bono = quita ? null : entero(b.bonus_amount, 'El bono', 1, 1_000_000) || null;
  if (!bonoAutos !== !bono) error(400, 'Para el bono escribe cuántos autos y de cuánto es');
  const t = ahora();
  const que = `Comisión de ${cond === 'nuevo' ? 'nuevos' : 'seminuevos'}${persona ? ` para ${persona.name}` : ''}: `;
  const nota = quita
    ? 'la quitó.'
    : `${tipo!.valor === 'fijo' ? `$${Math.round(valor).toLocaleString('es-MX')} por auto` : `${valor} ${tipo!.nombre}`}${bono ? `, con bono de $${bono.toLocaleString('es-MX')} al vender ${bonoAutos} en el mes` : ''}.`;
  await db.batch(
    agencias.flatMap((a) => [
      quita
        ? db.prepare('DELETE FROM commissions WHERE agency_id = ? AND condition = ? AND seller_id = ?').bind(a, cond, quien)
        : db
            .prepare('INSERT OR REPLACE INTO commissions (agency_id, condition, seller_id, kind, value, bonus_cars, bonus_amount, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(a, cond, quien, tipo!.valor, tipo!.valor === 'fijo' ? Math.round(valor) : Math.round(valor * 100) / 100, bonoAutos, bono, u.id, t),
      db.prepare('INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) SELECT ?, id, name, ?, ?, ? FROM agencies WHERE id = ?').bind(nuevoId(), u.id, que + nota, t, a),
    ]),
  );
  return c.json({ ok: true });
});
