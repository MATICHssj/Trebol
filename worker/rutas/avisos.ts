// La campana de cada quien y los teléfonos donde quiere recibir los avisos.
import { Hono } from 'hono';
import { requiereSesion } from '../auth';
import { enviarATodos } from '../avisos';
import { direccionValida, pushConfigurado, type Suscripcion } from '../push';
import type { App } from '../tipos';
import { ahora, error, texto } from '../util';

export const avisos = new Hono<App>();
avisos.use('*', requiereSesion);

avisos.get('/', async (c) => {
  const [lista, n] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare('SELECT id, kind, title, body, link, created_at, read_at FROM notices WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').bind(c.var.user.id),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM notices WHERE user_id = ? AND read_at IS NULL').bind(c.var.user.id),
  ]);
  return c.json({ avisos: lista.results, sin_leer: Number(n.results[0]?.n ?? 0) });
});

avisos.post('/leidos', async (c) => {
  const b = await c.req.json<{ id?: string }>().catch(() => ({}) as { id?: string });
  const id = texto(b.id, 40);
  await c.env.DB.prepare(`UPDATE notices SET read_at = ? WHERE user_id = ? AND read_at IS NULL${id ? ' AND id = ?' : ''}`)
    .bind(ahora(), c.var.user.id, ...(id ? [id] : []))
    .run();
  return c.json({ ok: true });
});

avisos.get('/telefono', (c) => c.json({ clave: pushConfigurado(c.env) ? c.env.VAPID_PUBLICA : null }));

avisos.post('/telefono', async (c) => {
  if (!pushConfigurado(c.env)) error(409, 'Los avisos al celular todavía no están activados en esta copia.');
  const b = await c.req.json<{ endpoint?: string; keys?: { p256dh?: string; auth?: string } }>();
  const endpoint = texto(b.endpoint, 1000);
  const p256dh = texto(b.keys?.p256dh, 200);
  const auth = texto(b.keys?.auth, 100);
  if (!endpoint || !p256dh || !auth || !direccionValida(endpoint)) error(400, 'Este navegador no se puede usar para recibir avisos.');
  const t = ahora();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    ).bind(endpoint, c.var.user.id, p256dh, auth, t),
    // La dirección de esta copia: la piden los servicios de avisos para saber quién manda
    c.env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_by, updated_at) VALUES ('sitio', ?, ?, ?)").bind(new URL(c.req.url).origin, c.var.user.id, t),
  ]);
  return c.json({ ok: true }, 201);
});

avisos.delete('/telefono', async (c) => {
  const b = await c.req.json<{ endpoint?: string }>();
  await c.env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(texto(b.endpoint, 1000) ?? '', c.var.user.id).run();
  return c.json({ ok: true });
});

/** «Mandar uno de prueba» a los teléfonos de quien lo pide. */
avisos.post('/telefono/prueba', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?').bind(c.var.user.id).all<Suscripcion>();
  if (!results.length) error(409, 'Primero activa los avisos en este teléfono.');
  const r = await enviarATodos(c.env, results, { title: 'Los avisos funcionan', body: 'Así te va a avisar la app.', link: '/avisos' });
  if (!r.includes('ok')) error(409, 'No se pudo entregar el aviso de prueba. Desactívalos y vuelve a activarlos.');
  return c.json({ ok: true });
});
