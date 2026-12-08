import { Hono } from 'hono';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error, nuevoId, texto } from '../util';

export const agencias = new Hono<App>();
agencias.use('*', requiereSesion);

agencias.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, name, address, phone, active FROM agencies ORDER BY active DESC, name',
  ).all();
  return c.json(results);
});

agencias.post('/', async (c) => {
  exigir(c, 'agencias.gestionar');
  const b = await c.req.json<Record<string, unknown>>();
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe el nombre de la agencia');
  const id = nuevoId(8);
  await c.env.DB.prepare('INSERT INTO agencies (id, name, address, phone, active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
    .bind(id, name, texto(b.address, 300), texto(b.phone, 40), ahora())
    .run();
  return c.json({ id }, 201);
});

agencias.put('/:id', async (c) => {
  exigir(c, 'agencias.gestionar');
  const id = c.req.param('id');
  const b = await c.req.json<Record<string, unknown>>();
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe el nombre de la agencia');
  const activa = b.active === false || b.active === 0 ? 0 : 1;
  if (!activa) {
    const n = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM cars WHERE agency_id = ? AND deleted_at IS NULL AND transit_id IS NULL',
    )
      .bind(id)
      .first<{ n: number }>();
    if ((n?.n ?? 0) > 0) error(409, `No se puede desactivar: todavía tiene ${n!.n} carro(s). Muévelos primero.`);
  }
  const r = await c.env.DB.prepare('UPDATE agencies SET name = ?, address = ?, phone = ?, active = ? WHERE id = ?')
    .bind(name, texto(b.address, 300), texto(b.phone, 40), activa, id)
    .run();
  if (!r.meta.changes) error(404, 'No existe esa agencia');
  return c.json({ ok: true });
});
