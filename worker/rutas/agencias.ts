import { Hono } from 'hono';
import { esEnlaceCorto, esTipoUbicacion, leerEnlaceMapa, puntoValido } from '../../shared/mapas';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, error, nuevoId, texto } from '../util';

// "Agencias" en la base; en la app se llaman ubicaciones: agencias, talleres, bodegas u otros lugares.
export const agencias = new Hono<App>();
agencias.use('*', requiereSesion);

agencias.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, a.kind, a.address, a.phone, a.notes, a.lat, a.lng, a.maps_url, a.active,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status != 'vendido') AS carros,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status = 'disponible') AS disponibles,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status = 'taller') AS en_taller,
            (SELECT COUNT(*) FROM movements m JOIN cars x ON x.id = m.car_id
              WHERE m.to_agency_id = a.id AND m.status = 'transito' AND x.deleted_at IS NULL) AS llegando
       FROM agencies a
      ORDER BY a.active DESC, CASE a.kind WHEN 'agencia' THEN 0 WHEN 'bodega' THEN 1 WHEN 'taller' THEN 2 ELSE 3 END, a.name`,
  ).all();
  return c.json(results);
});

function camposUbicacion(b: Record<string, unknown>) {
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe el nombre del lugar');
  const kind = b.kind === undefined ? 'agencia' : b.kind;
  if (!esTipoUbicacion(kind)) error(400, 'Tipo de lugar inválido');
  let lat: number | null = b.lat === null || b.lat === undefined || b.lat === '' ? null : Number(b.lat);
  let lng: number | null = b.lng === null || b.lng === undefined || b.lng === '' ? null : Number(b.lng);
  if (lat !== null || lng !== null) {
    if (!puntoValido(lat, lng)) error(400, 'La ubicación en el mapa no es válida');
    lat = Math.round(lat * 1e6) / 1e6;
    lng = Math.round(lng! * 1e6) / 1e6;
  }
  const maps = texto(b.maps_url, 1000);
  if (maps && !/^https:\/\//i.test(maps)) error(400, 'El enlace del mapa debe empezar con https://');
  return { name, kind, lat, lng, maps_url: maps, address: texto(b.address, 300), phone: texto(b.phone, 40), notes: texto(b.notes, 1000) };
}

agencias.post('/', async (c) => {
  exigir(c, 'agencias.gestionar');
  const f = camposUbicacion(await c.req.json<Record<string, unknown>>());
  const id = nuevoId(8);
  await c.env.DB.prepare(
    `INSERT INTO agencies (id, name, kind, address, phone, notes, lat, lng, maps_url, active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  )
    .bind(id, f.name, f.kind, f.address, f.phone, f.notes, f.lat, f.lng, f.maps_url, ahora())
    .run();
  return c.json({ id }, 201);
});

agencias.put('/:id', async (c) => {
  exigir(c, 'agencias.gestionar');
  const id = c.req.param('id');
  const b = await c.req.json<Record<string, unknown>>();
  const f = camposUbicacion(b);
  const activa = b.active === false || b.active === 0 ? 0 : 1;
  if (!activa) {
    const n = await c.env.DB.prepare(
      'SELECT COUNT(*) AS n FROM cars WHERE agency_id = ? AND deleted_at IS NULL AND transit_id IS NULL',
    )
      .bind(id)
      .first<{ n: number }>();
    if ((n?.n ?? 0) > 0) error(409, `No se puede desactivar: todavía tiene ${n!.n} carro(s). Muévelos primero.`);
  }
  const r = await c.env.DB.prepare(
    `UPDATE agencies SET name = ?, kind = ?, address = ?, phone = ?, notes = ?, lat = ?, lng = ?, maps_url = ?, active = ? WHERE id = ?`,
  )
    .bind(f.name, f.kind, f.address, f.phone, f.notes, f.lat, f.lng, f.maps_url, activa, id)
    .run();
  if (!r.meta.changes) error(404, 'No existe ese lugar');
  return c.json({ ok: true });
});

/** Lee un enlace de Google Maps (también los cortos maps.app.goo.gl) y devuelve sus coordenadas. */
agencias.post('/leer-enlace', async (c) => {
  const { url } = await c.req.json<{ url?: string }>();
  const texto = String(url ?? '').trim();
  if (!texto) error(400, 'Pega un enlace de Google Maps');
  let punto = leerEnlaceMapa(texto);
  let final = texto;
  if (!punto && esEnlaceCorto(texto)) {
    // Los enlaces cortos redirigen a la dirección completa, que trae las coordenadas.
    for (let i = 0; i < 4 && !punto; i++) {
      let r: Response;
      try {
        r = await fetch(final, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (TrebolInventario)' } });
      } catch {
        error(400, 'No se pudo abrir ese enlace. Copia la dirección completa desde el navegador o marca el punto en el mapa.');
      }
      const destino = r.headers.get('Location');
      if (!destino) break;
      final = new URL(destino, final).toString();
      punto = leerEnlaceMapa(final);
    }
  }
  if (!punto) {
    error(400, 'Ese enlace no trae coordenadas. En Google Maps toca el lugar, luego «Compartir» y copia el enlace, o marca el punto en el mapa.');
  }
  return c.json({ ...punto, url: final.startsWith('https://') ? final : null });
});

/** Busca una dirección (OpenStreetMap / Nominatim). Uso ocasional al registrar ubicaciones. */
agencias.get('/buscar-direccion', async (c) => {
  exigir(c, 'agencias.gestionar');
  const q = texto(c.req.query('q'), 200);
  if (!q || q.length < 3) return c.json([]);
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=mx&limit=6&accept-language=es&q=${encodeURIComponent(q)}`;
  let r: Response;
  try {
    r = await fetch(url, { headers: { 'User-Agent': 'TrebolInventario/0.1' } });
  } catch {
    error(400, 'No se pudo buscar la dirección. Intenta pegando un enlace de Google Maps.');
  }
  if (!r.ok) error(400, 'El buscador de direcciones no respondió. Intenta pegando un enlace de Google Maps.');
  const datos = (await r.json()) as { display_name: string; lat: string; lon: string }[];
  return c.json(datos.map((d) => ({ nombre: d.display_name, lat: Number(d.lat), lng: Number(d.lon) })));
});
