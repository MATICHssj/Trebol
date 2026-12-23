import { Hono } from 'hono';
import { limpiarMarca, LOGO_MAXIMO } from '../../shared/cliente.ts';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error } from '../util';

// Personalización de la agencia (nombre, colores, logo). La lectura es pública: la usa la página que abre el QR.
export const marca = new Hono<App>();

marca.get('/', async (c) => {
  const f = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'marca'").first<{ value: string }>();
  return c.json(f ? limpiarMarca(JSON.parse(f.value)) : {});
});

marca.put('/', requiereSesion, async (c) => {
  exigir(c, 'agencias.gestionar');
  const b = await c.req.json<Record<string, unknown>>();
  const m = limpiarMarca(b);
  if (!m.nombre) error(400, 'Escribe el nombre de la agencia');
  if (b.logo && !m.logo) error(400, `El logo no se pudo guardar: usa una imagen PNG o JPG de menos de ${Math.round(LOGO_MAXIMO / 1400)} KB`);
  await c.env.DB.prepare(
    `INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('marca', ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  )
    .bind(JSON.stringify(m), c.var.user.id, ahora())
    .run();
  return c.json(m);
});

marca.delete('/', requiereSesion, async (c) => {
  exigir(c, 'agencias.gestionar');
  await c.env.DB.prepare("DELETE FROM settings WHERE key = 'marca'").run();
  return c.json({ ok: true });
});
