// Reporte de ventas: lo vendido en un periodo, de las agencias y la línea de quien consulta.
import { Hono } from 'hono';
import { alcanceTotal, esLinea } from '../../shared/roles';
import type { Venta } from '../../shared/tipos';
import { inicioDia, misAgencias } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { fechaOpcional, hoyMexico } from '../util';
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
  // Quien ve todo el grupo ve también lo que vendieron las agencias que ya se quitaron
  const mias = alcanceTotal(u)
    ? (await c.env.DB.prepare("SELECT id FROM agencies WHERE kind IN ('agencia', 'bodega')").all<{ id: string }>()).results.map((a) => a.id)
    : await misAgencias(c.env.DB, u);
  const costos = u.permissions.includes('costos.ver');
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.brand, c.model, c.year, c.version, c.color, c.condition, c.stock_number, c.home_agency_id AS agency_id, a.name AS agency_name,
            c.sold_by AS seller_id, u.name AS seller_name, c.reserved_for AS client, c.sold_at, c.sold_price, c.created_at, c.cost,
            (SELECT SUM(g.amount) FROM expenses g WHERE g.car_id = c.id) AS gastos
       FROM cars c LEFT JOIN agencies a ON a.id = c.home_agency_id LEFT JOIN users u ON u.id = c.sold_by
      WHERE c.status = 'vendido' AND c.deleted_at IS NULL AND c.sold_at >= ? AND c.sold_at < ?
        AND c.home_agency_id IN (SELECT value FROM json_each(?)) ${linea ? 'AND c.condition = ?' : ''}
      ORDER BY c.sold_at DESC LIMIT 3000`,
  )
    .bind(inicioDia(desde), inicioDia(hasta, 1), JSON.stringify(q.agencia ? mias.filter((x) => x === q.agencia) : mias), ...(linea ? [linea] : []))
    .all<Venta & { brand: string; model: string; year: number | null; created_at: string }>();
  return c.json({
    desde,
    hasta,
    ve_costos: costos,
    ventas: results.map(({ brand, model, year, created_at, ...v }) => ({
      ...v,
      label: etiqueta({ brand, model, year }),
      dias: Math.max(0, Math.round((Date.parse(v.sold_at) - Date.parse(created_at)) / 86_400_000)),
      cost: costos ? v.cost : null,
      gastos: costos ? (v.gastos ?? 0) : null,
    })),
  });
});
