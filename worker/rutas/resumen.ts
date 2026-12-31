import { Hono } from 'hono';
import { alcanceTotal } from '../../shared/roles';
import { sinVenta } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { error } from '../util';
import { aCarro, SELECT_CARRO } from './carros';

export const resumen = new Hono<App>();
resumen.use('/resumen', requiereSesion);
resumen.use('/exportar', requiereSesion);

resumen.get('/resumen', async (c) => {
  if (!alcanceTotal(c.var.user)) error(403, 'El resumen de todo el grupo es de Dirección y la gerencia general. Lo tuyo está en tu panel.');
  const db = c.env.DB;
  // Opcional: solo nuevos o solo seminuevos
  const tipo = c.req.query('tipo');
  const t = tipo === 'nuevo' || tipo === 'seminuevo' ? tipo : null;
  const ft = t ? ' AND c.condition = ?' : '';
  const pt = t ? [t] : [];
  const dia = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const [estados, transito, agencias, transitos, actividad, pendientes, avisos, antiguedad] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT status, COUNT(*) AS n FROM cars c WHERE deleted_at IS NULL AND delivered_at IS NULL${ft} GROUP BY status`).bind(...pt),
    db.prepare(`SELECT COUNT(*) AS n FROM cars c WHERE deleted_at IS NULL AND transit_id IS NOT NULL${ft}`).bind(...pt),
    db.prepare(
      `SELECT a.id, a.name, a.kind, a.lat, a.lng,
              SUM(CASE WHEN c.id IS NOT NULL AND c.status != 'vendido' THEN 1 ELSE 0 END) AS total,
              SUM(CASE WHEN c.status = 'disponible' THEN 1 ELSE 0 END) AS disponible,
              SUM(CASE WHEN c.status = 'apartado' THEN 1 ELSE 0 END) AS apartado,
              SUM(CASE WHEN c.status = 'vendido' THEN 1 ELSE 0 END) AS vendido,
              SUM(CASE WHEN c.status = 'taller' THEN 1 ELSE 0 END) AS taller,
              (SELECT COUNT(*) FROM movements m JOIN cars mc ON mc.id = m.car_id
                WHERE m.to_agency_id = a.id AND m.status = 'transito' AND mc.deleted_at IS NULL${t ? ' AND mc.condition = ?' : ''}) AS llegando
         FROM agencies a
         LEFT JOIN cars c ON c.agency_id = a.id AND c.deleted_at IS NULL AND c.transit_id IS NULL AND c.delivered_at IS NULL${ft}
        WHERE a.active = 1
        GROUP BY a.id ORDER BY CASE a.kind WHEN 'agencia' THEN 0 WHEN 'bodega' THEN 1 WHEN 'taller' THEN 2 ELSE 3 END, a.name`,
    ).bind(...pt, ...pt),
    db.prepare(`${SELECT_CARRO} WHERE c.deleted_at IS NULL AND c.transit_id IS NOT NULL${ft} ORDER BY m.started_at`).bind(...pt),
    db.prepare(
      `SELECT e.id, e.type, e.message, e.created_at, u.name AS user_name, e.car_id,
              c.brand, c.model, c.year
         FROM car_events e
         JOIN cars c ON c.id = e.car_id
         LEFT JOIN users u ON u.id = e.user_id
        WHERE 1 = 1${ft}
        ORDER BY e.created_at DESC LIMIT 20`,
    ).bind(...pt),
    db.prepare("SELECT COUNT(*) AS n FROM users WHERE status = 'pendiente'"),
    db.prepare(
      `SELECT r.id, r.car_id, r.agency_id, ra.name AS agency_name, r.notes, r.status, r.created_by, cu.name AS created_by_name,
              r.created_at, c.brand, c.model, c.year, ca.name AS car_agency_name, (c.transit_id IS NOT NULL) AS car_en_transito
         FROM reports r
         JOIN cars c ON c.id = r.car_id AND c.deleted_at IS NULL
         LEFT JOIN agencies ra ON ra.id = r.agency_id
         LEFT JOIN agencies ca ON ca.id = c.agency_id
         LEFT JOIN users cu ON cu.id = r.created_by
        WHERE r.status = 'abierto'${ft} ORDER BY r.created_at DESC LIMIT 30`,
    ).bind(...pt),
    // Antigüedad del inventario (días desde el alta), sin vendidos
    db.prepare(
      `SELECT SUM(created_at > ?) AS hasta30, SUM(created_at <= ? AND created_at > ?) AS de31a60,
              SUM(created_at <= ? AND created_at > ?) AS de61a90, SUM(created_at <= ?) AS mas90
         FROM cars c WHERE deleted_at IS NULL AND status != 'vendido'${ft}`,
    ).bind(dia(30), dia(30), dia(60), dia(60), dia(90), dia(90), ...pt),
  ]);

  const por_estado = { disponible: 0, apartado: 0, vendido: 0, taller: 0 } as Record<string, number>;
  let total = 0;
  for (const r of estados.results) {
    por_estado[r.status as string] = r.n as number;
    total += r.n as number;
  }

  return c.json({
    total,
    en_transito: (transito.results[0]?.n as number) ?? 0,
    por_estado,
    por_agencia: agencias.results,
    transitos: transitos.results.map((f) => {
      const carro = aCarro(f as never);
      return {
        ...carro.transito,
        car_id: carro.id,
        car_label: `${carro.brand} ${carro.model} ${carro.year ?? ''}`.trim(),
        car_color: carro.color,
        car_plates: carro.plates,
        car_cover: carro.cover_photo_id,
      };
    }),
    actividad: actividad.results.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      created_at: e.created_at,
      user_name: e.user_name,
      car_id: e.car_id,
      car_label: `${e.brand} ${e.model} ${e.year ?? ''}`.trim(),
    })),
    reportes: avisos.results.map(({ brand, model, year, car_en_transito, ...r }) => ({
      ...r,
      car_label: `${brand} ${model} ${year ?? ''}`.trim(),
      car_en_transito: !!car_en_transito,
    })),
    usuarios_pendientes: c.var.user.permissions.includes('usuarios.gestionar') ? (pendientes.results[0]?.n ?? 0) : 0,
    antiguedad: {
      hasta30: Number(antiguedad.results[0]?.hasta30 ?? 0),
      de31a60: Number(antiguedad.results[0]?.de31a60 ?? 0),
      de61a90: Number(antiguedad.results[0]?.de61a90 ?? 0),
      mas90: Number(antiguedad.results[0]?.mas90 ?? 0),
    },
  });
});

// Datos completos para la exportación a Excel
resumen.get('/exportar', async (c) => {
  exigir(c, 'exportar');
  const db = c.env.DB;
  const [carrosRes, movs] = await db.batch<Record<string, unknown>>([
    db.prepare(`${SELECT_CARRO} WHERE c.deleted_at IS NULL AND c.delivered_at IS NULL ORDER BY a.name, c.brand, c.model`),
    db.prepare(
      `SELECT m.started_at, m.closed_at, m.status, m.notes, m.close_notes,
              c.brand, c.model, c.year, c.plates, c.vin, c.stock_number,
              fa.name AS from_name, ta.name AS to_name,
              COALESCE(du.name, m.driver_name) AS driver, su.name AS started_by, cu.name AS closed_by
         FROM movements m
         JOIN cars c ON c.id = m.car_id
         LEFT JOIN agencies fa ON fa.id = m.from_agency_id
         LEFT JOIN agencies ta ON ta.id = m.to_agency_id
         LEFT JOIN users du ON du.id = m.driver_id
         LEFT JOIN users su ON su.id = m.started_by
         LEFT JOIN users cu ON cu.id = m.closed_by
        ORDER BY m.started_at DESC LIMIT 5000`,
    ),
  ]);
  return c.json({ carros: carrosRes.results.map((f) => sinVenta(c.var.user, aCarro(f as never))), movimientos: movs.results });
});
