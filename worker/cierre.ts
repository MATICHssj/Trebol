// La hoja de cada mes: se hace sola el día 1 y ya no cambia, aunque después se corrija una comisión.
import type { ReglaComision } from '../shared/comisiones';
import type { CierreMes, VentaCierre } from '../shared/datos';
import { inicioDia } from './alcance';
import { ahora, hoyMexico } from './util';

const LABEL = "c.brand || ' ' || c.model || COALESCE(' ' || c.year, '')";
export function mesMas(mes: string, n: number): string {
  const [a, b] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, b - 1 + n, 15)).toISOString().slice(0, 7);
}

async function hacerCierre(db: D1Database, mes: string, ejemplo: boolean): Promise<CierreMes> {
  const [desde, hasta] = [inicioDia(`${mes}-01`), inicioDia(`${mesMas(mes, 1)}-01`)];
  // Pasados unos días el inventario ya es otro: no se pone uno que no era
  const aTiempo = ejemplo || Date.now() - Date.parse(hasta) < 5 * 86_400_000;
  const [agencias, ventas, reglas, taller, inventario] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT id, name FROM agencies WHERE kind IN ('agencia', 'bodega') ORDER BY name"),
    db
      .prepare(
        `SELECT c.id, ${LABEL} AS label, c.version, c.color, c.condition, c.stock_number, c.home_agency_id AS agency_id, a.name AS agency_name, c.sold_by AS seller_id, u.name AS seller_name,
                u.area AS seller_area, c.sold_at, c.sold_price, c.cost, COALESCE((SELECT SUM(g.amount) FROM expenses g WHERE g.car_id = c.id), 0) AS gastos,
                MAX(0, CAST(ROUND(julianday(c.sold_at) - julianday(c.created_at)) AS INTEGER)) AS dias
           FROM cars c LEFT JOIN agencies a ON a.id = c.home_agency_id LEFT JOIN users u ON u.id = c.sold_by
          WHERE c.status = 'vendido' AND c.deleted_at IS NULL AND c.sold_at >= ? AND c.sold_at < ? ORDER BY c.sold_at`,
      )
      .bind(desde, hasta),
    db.prepare('SELECT agency_id, condition, seller_id, kind, value, bonus_cars, bonus_amount FROM commissions'),
    db
      .prepare(
        `SELECT c.home_agency_id AS agency_id, c.condition, ${LABEL} AS label, COALESCE(t.name, w.shop_name, '') AS taller, w.work, COALESCE(w.final_cost, w.estimate) AS costo, w.status, w.created_at AS abierta, w.closed_at AS cerrada
           FROM work_orders w JOIN cars c ON c.id = w.car_id LEFT JOIN agencies t ON t.id = w.agency_id
          WHERE w.status != 'cancelada' AND w.created_at < ?2 AND (w.closed_at IS NULL OR w.closed_at >= ?1) ORDER BY w.created_at`,
      )
      .bind(desde, hasta),
    db
      .prepare(
        `SELECT c.id, ${LABEL} AS label, c.version, c.color, c.condition, c.stock_number, c.plates, c.home_agency_id AS agency_id, a.name AS agency_name, c.status, c.price,
                MAX(0, CAST(julianday('now') - julianday(c.created_at) AS INTEGER)) AS dias
           FROM cars c LEFT JOIN agencies a ON a.id = c.home_agency_id
          WHERE c.deleted_at IS NULL AND c.status != 'vendido' ORDER BY c.created_at`,
      ),
  ]);
  return {
    mes,
    hecho_at: ahora(),
    agencias: agencias.results as CierreMes['agencias'],
    ventas: ventas.results as unknown as VentaCierre[],
    reglas: reglas.results as unknown as ReglaComision[],
    taller: taller.results as CierreMes['taller'],
    inventario: aTiempo ? (inventario.results as CierreMes['inventario']) : null,
  };
}

/**
 * Cierra los meses terminados que falten (hasta seis atrás, si hubo ventas). Uno ya cerrado no se vuelve a hacer.
 * `ejemplo`: en la demostración, la última hoja lleva el inventario de hoy para enseñar la pestaña.
 */
export async function cerrarMeses(db: D1Database, o: { ejemplo?: boolean } = {}) {
  const este = hoyMexico().slice(0, 7);
  const { results } = await db.prepare('SELECT month FROM month_closes WHERE month >= ?').bind(mesMas(este, -6)).all<{ month: string }>();
  const hechos = new Set(results.map((r) => r.month));
  for (let i = 6; i >= 1; i--) {
    const mes = mesMas(este, -i);
    if (hechos.has(mes)) continue;
    const c = await hacerCierre(db, mes, !!o.ejemplo && i === 1);
    if (!c.ventas.length && i > 1) continue;
    await db.prepare('INSERT OR IGNORE INTO month_closes (month, data, created_at) VALUES (?, ?, ?)').bind(mes, JSON.stringify(c), c.hecho_at).run();
  }
}
