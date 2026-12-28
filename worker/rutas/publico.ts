import { Hono } from 'hono';
import { PRIVACIDAD_INICIAL, privacidadLista } from '../../shared/clientes';
import { leerAjuste } from '../ajustes';
import type { CarroPublico } from '../../shared/tipos';
import type { App } from '../tipos';
import { hoyMexico } from '../util';

// Lo único público del inventario: la ficha de un auto, para quien escanea su código QR en la agencia.
// Va sin placas, VIN, notas internas, historial ni quién lo movió. No hay forma de pedir la lista de autos:
// sin el código (el id del auto, que es al azar) no se puede ver ninguno.
export const publico = new Hono<App>();

// Visible para quien escanea: con la ficha encendida, disponible y en (o rumbo a) una agencia o bodega.
const VISIBLE = `c.deleted_at IS NULL AND c.published = 1 AND c.status = 'disponible'
  AND COALESCE(ta.kind, a.kind) IN ('agencia', 'bodega')`;

/** El aviso de privacidad, para mandárselo a los clientes. */
publico.get('/privacidad', async (c) => {
  const p = await leerAjuste(c.env.DB, 'privacidad', PRIVACIDAD_INICIAL);
  return c.json(privacidadLista(p) ? p : null);
});

publico.get('/carros/:id', async (c) => {
  const id = c.req.param('id');
  const f = await c.env.DB.prepare(
    `SELECT c.id, c.condition, c.brand, c.model, c.version, c.year, c.color, c.mileage, c.transmission, c.price,
            c.sale_price, c.promo_text, c.promo_until, c.stock_number, c.public_description, c.cover_photo_id,
            CASE WHEN c.transit_id IS NULL THEN a.name END AS agencia
       FROM cars c
       LEFT JOIN agencies a  ON a.id = c.agency_id
       LEFT JOIN movements m ON m.id = c.transit_id
       LEFT JOIN agencies ta ON ta.id = m.to_agency_id
      WHERE c.id = ? AND ${VISIBLE}`,
  )
    .bind(id)
    .first<Omit<CarroPublico, 'fotos'> & { cover_photo_id: string | null }>();
  // Puede existir pero ya no estar a la venta: se dice sin dar detalles.
  if (!f) return c.json({ disponible: false }, 404);
  const { results } = await c.env.DB.prepare('SELECT id FROM photos WHERE car_id = ? ORDER BY (id = ?) DESC, created_at')
    .bind(id, f.cover_photo_id ?? '')
    .all<{ id: string }>();
  const { cover_photo_id: _portada, ...auto } = f;
  const vigente = !f.promo_until || f.promo_until >= hoyMexico();
  const carro: CarroPublico = {
    ...auto,
    // Los nuevos no muestran kilometraje (son de agencia)
    mileage: f.condition === 'nuevo' ? null : f.mileage,
    sale_price: vigente && f.sale_price !== null && f.price !== null && f.sale_price < f.price ? f.sale_price : null,
    promo_text: vigente ? f.promo_text : null,
    promo_until: vigente ? f.promo_until : null,
    fotos: results.map((r) => r.id),
  };
  return c.json({ disponible: true, carro });
});
