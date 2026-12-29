import { Hono } from 'hono';
import { eventoSinVenta, sinVenta, veVenta } from '../alcance';
import { requiereSesion } from '../auth';
import type { App } from '../tipos';
import { error } from '../util';
import { aCarro, SELECT_CARRO } from './carros';

// El apartado de una agencia: lo que hay ahí, sus carros que están fuera, los de otras agencias
// que tiene, lo que viene llegando y lo que salió. Se puede filtrar a nuevos o seminuevos.
export const espacio = new Hono<App>();
espacio.use('*', requiereSesion);

espacio.get('/', async (c) => {
  const id = c.req.query('agencia');
  const tipo = c.req.query('tipo');
  if (!id) error(400, 'Falta la agencia');
  if (tipo && tipo !== 'nuevo' && tipo !== 'seminuevo') error(400, 'Tipo inválido');
  const db = c.env.DB;
  const agencia = await db
    .prepare('SELECT id, name, kind, brand, address, phone, notes, lat, lng, maps_url, active FROM agencies WHERE id = ?')
    .bind(id)
    .first();
  if (!agencia) error(404, 'No existe esa agencia');

  // Filtro por tipo que se agrega a cada consulta
  const ft = tipo ? ' AND c.condition = ?' : '';
  const pt = tipo ? [tipo] : [];
  const base = `${SELECT_CARRO} WHERE c.deleted_at IS NULL${ft}`;

  const [aqui, fuera, ajenos, llegando, saliendo, actividad] = await db.batch<Record<string, unknown>>([
    db.prepare(`${base} AND c.agency_id = ? AND c.transit_id IS NULL AND c.status != 'vendido' ORDER BY c.updated_at DESC LIMIT 200`).bind(...pt, id),
    db.prepare(
      `${base} AND c.home_agency_id = ? AND c.status != 'vendido' AND (c.transit_id IS NOT NULL OR c.agency_id IS NOT c.home_agency_id)
        ORDER BY c.updated_at DESC LIMIT 100`,
    ).bind(...pt, id),
    db.prepare(
      `${base} AND c.agency_id = ? AND c.transit_id IS NULL AND c.home_agency_id IS NOT c.agency_id AND c.status != 'vendido'
        ORDER BY c.updated_at DESC LIMIT 100`,
    ).bind(...pt, id),
    db.prepare(`${base} AND m.to_agency_id = ? ORDER BY m.started_at LIMIT 100`).bind(...pt, id),
    db.prepare(`${base} AND m.from_agency_id = ? ORDER BY m.started_at LIMIT 100`).bind(...pt, id),
    db.prepare(
      `SELECT e.id, e.type, e.message, e.created_at, e.user_id, u.name AS user_name, e.car_id, c.brand, c.model, c.year,
              c.home_agency_id, c.condition, c.sold_by, c.reserved_by, c.status
         FROM car_events e
         JOIN cars c ON c.id = e.car_id
         LEFT JOIN users u ON u.id = e.user_id
        WHERE (c.home_agency_id = ? OR c.agency_id = ?)${ft}
        ORDER BY e.created_at DESC LIMIT 15`,
    ).bind(id, id, ...pt),
  ]);

  const lista = (r: { results: Record<string, unknown>[] }) => r.results.map((f) => sinVenta(c.var.user, aCarro(f as never)));
  const carrosAqui = lista(aqui);
  return c.json({
    agencia,
    tipo: tipo ?? null,
    conteos: {
      aqui: carrosAqui.length,
      disponibles: carrosAqui.filter((x) => x.status === 'disponible').length,
      apartados: carrosAqui.filter((x) => x.status === 'apartado').length,
      nuevos: carrosAqui.filter((x) => x.condition === 'nuevo').length,
      seminuevos: carrosAqui.filter((x) => x.condition === 'seminuevo').length,
      fuera: fuera.results.length,
      ajenos: ajenos.results.length,
      llegando: llegando.results.length,
      saliendo: saliendo.results.length,
    },
    aqui: carrosAqui,
    fuera: lista(fuera),
    ajenos: lista(ajenos),
    llegando: lista(llegando),
    saliendo: lista(saliendo),
    actividad: (actividad.results as unknown as (Parameters<typeof veVenta>[1] & { id: string; type: string; message: string; created_at: string; user_id: string | null; user_name: string | null; car_id: string; brand: string; model: string; year: number | null })[]).map(
      ({ brand, model, year, home_agency_id, condition, sold_by, reserved_by, status, ...e }) => ({
        ...eventoSinVenta(c.var.user, veVenta(c.var.user, { home_agency_id, condition, sold_by, reserved_by, status }), e),
        car_label: `${brand} ${model} ${year ?? ''}`.trim(),
      }),
    ),
  });
});
