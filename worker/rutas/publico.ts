import { Hono } from 'hono';
import { normalizar } from '../../shared/texto';
import type { CarroPublico } from '../../shared/tipos';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';

// Catálogo para clientes: sin sesión y solo con lo que un cliente debe ver
// (sin placas, VIN, notas internas, historial ni quién movió el carro).
export const publico = new Hono<App>();

const SELECT_PUBLICO = `
  SELECT c.id, c.condition, c.brand, c.model, c.version, c.year, c.color, c.mileage, c.transmission, c.price,
         c.sale_price, c.promo_text, c.promo_until, c.stock_number, c.cover_photo_id, c.public_description,
         (c.transit_id IS NOT NULL) AS en_camino,
         COALESCE(ta.id, a.id) AS ag_id, COALESCE(ta.name, a.name) AS ag_name, COALESCE(ta.address, a.address) AS ag_address,
         COALESCE(ta.phone, a.phone) AS ag_phone, COALESCE(ta.lat, a.lat) AS ag_lat, COALESCE(ta.lng, a.lng) AS ag_lng
    FROM cars c
    LEFT JOIN agencies a  ON a.id = c.agency_id
    LEFT JOIN movements m ON m.id = c.transit_id
    LEFT JOIN agencies ta ON ta.id = m.to_agency_id`;

// Visible para clientes: publicado, disponible y en (o rumbo a) una agencia o bodega.
const VISIBLE = `c.deleted_at IS NULL AND c.published = 1 AND c.status = 'disponible'
  AND COALESCE(ta.kind, a.kind) IN ('agencia', 'bodega')`;

type FilaPublica = Omit<CarroPublico, 'agencia' | 'en_camino' | 'fotos'> & {
  en_camino: number;
  ag_id: string | null;
  ag_name: string | null;
  ag_address: string | null;
  ag_phone: string | null;
  ag_lat: number | null;
  ag_lng: number | null;
};

function aPublico(f: FilaPublica, hoy: string, conDescripcion = false): CarroPublico {
  const vigente = !f.promo_until || f.promo_until >= hoy;
  const { ag_id, ag_name, ag_address, ag_phone, ag_lat, ag_lng, public_description, ...resto } = f;
  return {
    ...resto,
    // Los nuevos no muestran kilometraje (son de agencia)
    mileage: f.condition === 'nuevo' ? null : f.mileage,
    sale_price: vigente && f.sale_price !== null && f.price !== null && f.sale_price < f.price ? f.sale_price : null,
    promo_text: vigente ? f.promo_text : null,
    promo_until: vigente ? f.promo_until : null,
    en_camino: !!f.en_camino,
    ...(conDescripcion ? { public_description } : {}),
    agencia: ag_id ? { id: ag_id, name: ag_name!, address: ag_address, phone: ag_phone, lat: ag_lat, lng: ag_lng } : null,
  };
}

publico.get('/catalogo', async (c) => {
  const where = [VISIBLE];
  const params: unknown[] = [];
  const tipo = c.req.query('tipo');
  if (tipo === 'nuevo' || tipo === 'seminuevo') {
    where.push('c.condition = ?');
    params.push(tipo);
  }
  const agencia = c.req.query('agencia');
  if (agencia) {
    where.push('COALESCE(ta.id, a.id) = ?');
    params.push(agencia);
  }
  for (const t of normalizar(c.req.query('q') ?? '').split(' ').map((x) => x.replace(/[-.]/g, '')).filter(Boolean).slice(0, 6)) {
    // Solo campos públicos (no se busca en notas internas, placas ni VIN)
    where.push("lower(c.brand || ' ' || c.model || ' ' || COALESCE(c.version, '') || ' ' || COALESCE(c.year, '') || ' ' || COALESCE(c.color, '') || ' ' || COALESCE(c.stock_number, '')) LIKE ? ESCAPE '\\'");
    params.push(`%${t.replace(/[\\%_]/g, (m) => '\\' + m)}%`);
  }
  const orden =
    c.req.query('orden') === 'precio' ? 'COALESCE(c.sale_price, c.price) ASC' : c.req.query('orden') === 'precio-desc' ? 'COALESCE(c.sale_price, c.price) DESC' : 'c.brand, c.model, c.year DESC';
  const { results } = await c.env.DB.prepare(`${SELECT_PUBLICO} WHERE ${where.join(' AND ')} ORDER BY ${orden} LIMIT 500`)
    .bind(...params)
    .all<FilaPublica>();
  const hoy = hoyMexico();
  return c.json(results.map((f) => aPublico(f, hoy)));
});

publico.get('/carros/:id', async (c) => {
  const id = c.req.param('id');
  const f = await c.env.DB.prepare(`${SELECT_PUBLICO} WHERE c.id = ? AND ${VISIBLE}`).bind(id).first<FilaPublica>();
  if (!f) {
    // Puede existir pero ya no estar a la venta: se dice sin dar detalles.
    return c.json({ disponible: false }, 404);
  }
  const { results } = await c.env.DB.prepare('SELECT id FROM photos WHERE car_id = ? ORDER BY (id = ?) DESC, created_at')
    .bind(id, f.cover_photo_id ?? '')
    .all<{ id: string }>();
  return c.json({ disponible: true, carro: { ...aPublico(f, hoyMexico(), true), fotos: results.map((r) => r.id) } });
});

publico.get('/promociones', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, title, body, condition, until FROM promos WHERE active = 1 AND (until IS NULL OR until >= ?) ORDER BY created_at DESC LIMIT 10`,
  )
    .bind(hoyMexico())
    .all();
  return c.json(results);
});

publico.get('/agencias', async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name, address, phone, lat, lng FROM agencies WHERE active = 1 AND kind = 'agencia' ORDER BY name",
  ).all();
  return c.json(results);
});

// ---------------------------------------------------------------------------
// Administración de promociones (con sesión)

export const promociones = new Hono<App>();
promociones.use('*', requiereSesion);

promociones.get('/', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, title, body, condition, until, active, created_at FROM promos ORDER BY active DESC, created_at DESC').all();
  return c.json(results);
});

function camposPromo(b: Record<string, unknown>) {
  const title = texto(b.title, 120);
  if (!title) error(400, 'Escribe el título de la promoción');
  const condition = b.condition === 'nuevo' || b.condition === 'seminuevo' ? b.condition : null;
  return { title, body: texto(b.body, 600), condition, until: fechaOpcional(b.until, 'Vigencia'), active: b.active === false || b.active === 0 ? 0 : 1 };
}

promociones.post('/', async (c) => {
  exigir(c, 'catalogo.gestionar');
  const p = camposPromo(await c.req.json());
  const id = nuevoId();
  await c.env.DB.prepare('INSERT INTO promos (id, title, body, condition, until, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, p.title, p.body, p.condition, p.until, p.active, c.var.user.id, ahora())
    .run();
  return c.json({ id }, 201);
});

promociones.put('/:id', async (c) => {
  exigir(c, 'catalogo.gestionar');
  const p = camposPromo(await c.req.json());
  const r = await c.env.DB.prepare('UPDATE promos SET title = ?, body = ?, condition = ?, until = ?, active = ? WHERE id = ?')
    .bind(p.title, p.body, p.condition, p.until, p.active, c.req.param('id'))
    .run();
  if (!r.meta.changes) error(404, 'No existe esa promoción');
  return c.json({ ok: true });
});

promociones.delete('/:id', async (c) => {
  exigir(c, 'catalogo.gestionar');
  await c.env.DB.prepare('DELETE FROM promos WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});
