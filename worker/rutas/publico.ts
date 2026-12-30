import { Hono } from 'hono';
import { PRIVACIDAD_INICIAL, privacidadLista, telefono10 } from '../../shared/clientes';
import type { CarroPublico } from '../../shared/tipos';
import { leerAjuste, modulosApagados } from '../ajustes';
import { frenar } from '../auth';
import { avisar } from '../avisos';
import type { App } from '../tipos';
import { ahora, error, hoyMexico, nuevoId, texto } from '../util';
import { evento } from './carros';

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

/** Qué puede pedir un cliente, según lo que usa la agencia. */
async function quePide(db: D1Database): Promise<CarroPublico['pide']> {
  const apagados = await modulosApagados(db);
  return { info: !apagados.includes('prospectos'), cita: !apagados.includes('citas') };
}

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
    .first<Omit<CarroPublico, 'fotos' | 'pide'> & { cover_photo_id: string | null }>();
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
    pide: await quePide(c.env.DB),
  };
  return c.json({ disponible: true, carro });
});

const DIAS_MAX = 30;

/**
 * Quien escaneó el auto quiere que le llamen o pide una cita. Le llega a un asesor de esa agencia: al que ya lo atiende o, si es
 * nuevo, al que tenga menos clientes abiertos. Al cliente nunca se le dice si ya estaba registrado ni con quién.
 */
publico.post('/carros/:id/solicitud', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const b = await c.req.json<Record<string, unknown>>();
  await frenar(db, `solicitud ip ${c.req.header('CF-Connecting-IP') ?? ''}`, 20, 'Hay demasiadas solicitudes desde esta conexión. Espera unos minutos o acércate a un asesor.');
  // Casilla que una persona no ve: si viene llena, es un programa
  if (b.sitio) return c.json({ ok: true });
  const nombre = texto(b.nombre, 80);
  if (!nombre) error(400, 'Escribe tu nombre');
  const tel = texto(b.telefono, 30);
  const key = telefono10(tel);
  if (!key) error(400, 'Escribe tu teléfono a 10 dígitos');
  if (b.privacidad !== true) error(400, 'Para que te llamen, acepta que la agencia use tu teléfono');
  const quiere = b.quiere === 'visita' || b.quiere === 'prueba' ? b.quiere : 'info';
  const mensaje = texto(b.mensaje, 300);
  const pide = await quePide(db);
  if (quiere === 'info' ? !pide.info : !pide.cita) error(409, 'Por ahora eso no se puede pedir desde aquí. Acércate a un asesor.');

  const auto = await db
    .prepare(
      `SELECT c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.condition, c.home_agency_id,
              CASE WHEN c.transit_id IS NULL AND a.kind = 'agencia' THEN a.id ELSE c.home_agency_id END AS agencia
         FROM cars c LEFT JOIN agencies a ON a.id = c.agency_id LEFT JOIN movements m ON m.id = c.transit_id LEFT JOIN agencies ta ON ta.id = m.to_agency_id
        WHERE c.id = ? AND ${VISIBLE}`,
    )
    .bind(id)
    .first<{ label: string; condition: string; home_agency_id: string | null; agencia: string | null }>();
  if (!auto?.agencia) error(404, 'Este auto ya no está disponible. Pregunta a un asesor por uno parecido.');

  let cuando: string | null = null;
  if (quiere !== 'info') {
    const dia = String(b.dia ?? '');
    const hora = String(b.hora ?? '');
    const t = /^\d{4}-\d{2}-\d{2}$/.test(dia) && /^\d{2}:\d{2}$/.test(hora) ? Date.parse(`${dia}T${hora}:00-06:00`) : NaN;
    if (!Number.isFinite(t)) error(400, 'Elige el día y la hora');
    if (hora < '09:00' || hora > '19:00') error(400, 'Elige una hora entre 9 de la mañana y 7 de la noche');
    if (t < Date.now() + 30 * 60_000) error(400, 'Elige una hora más adelante');
    if (t > Date.now() + DIAS_MAX * 86_400_000) error(400, `Elige un día dentro de los próximos ${DIAS_MAX}`);
    cuando = new Date(t).toISOString();
  }

  // Solo cuentan las que venían bien: equivocarse en la fecha no bloquea a nadie
  await frenar(db, `solicitud tel ${key}`, 4, 'Ya recibimos tu solicitud. Un asesor te va a llamar.');

  const VENDE = "u.status = 'activo' AND EXISTS (SELECT 1 FROM json_each(u.permissions) p WHERE p.value = 'carros.vender')";
  const asesor =
    (pide.info
      ? await db.prepare(`SELECT u.id, l.agency_id AS agencia FROM leads l JOIN users u ON u.id = l.seller_id WHERE l.phone_key = ? AND l.closed_at IS NULL AND ${VENDE}`).bind(key).first<{ id: string; agencia: string }>()
      : null) ??
    (await db
      .prepare(
        `SELECT u.id, ?1 AS agencia FROM users u
          WHERE ${VENDE} AND (u.area IS NULL OR u.area = ?2)
            AND (u.agency_id = ?1 OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = u.id AND x.agency_id = ?1) OR u.role IN ('gerente_general', 'director'))
          ORDER BY CASE WHEN u.role IN ('gerente_general', 'director') THEN 2 WHEN u.role LIKE 'gerente%' THEN 1 ELSE 0 END,
                   (SELECT COUNT(*) FROM leads l WHERE l.seller_id = u.id AND l.closed_at IS NULL) + (SELECT COUNT(*) FROM appointments q WHERE q.seller_id = u.id AND q.to_confirm = 1 AND q.status = 'agendada'), u.id
          LIMIT 1`,
      )
      .bind(auto.agencia, auto.condition)
      .first<{ id: string; agencia: string }>());
  if (!asesor) error(409, 'Por ahora no hay un asesor que reciba tu solicitud. Acércate a la agencia.');

  const t = ahora();
  const hoy = hoyMexico();
  const FECHA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  const pidio = quiere === 'info' ? 'pidió que le llamen' : `pidió ${quiere === 'prueba' ? 'una prueba de manejo' : 'una cita'} para el ${FECHA.format(new Date(cuando!))}`;
  const s: D1PreparedStatement[] = [evento(db, id, null, 'cita', `Un cliente escaneó el QR y ${pidio}.`)];
  if (pide.info) {
    s.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO leads (id, agency_id, seller_id, client_name, client_phone, phone_key, source, stage, car_id, next_on, privacy_at, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'qr', 'nuevo', ?, ?, ?, ?, ?, ?)`,
        )
        .bind(nuevoId(), auto.agencia, asesor.id, nombre, tel, key, id, hoy, t, asesor.id, t, t),
      // Si ya era cliente, sube a lo de hoy; y si quien lo atendía ya no está, pasa a quien sí
      db.prepare('UPDATE leads SET next_on = ?, car_id = COALESCE(car_id, ?), seller_id = ?, privacy_at = COALESCE(privacy_at, ?), updated_at = ? WHERE phone_key = ? AND closed_at IS NULL').bind(hoy, id, asesor.id, t, t, key),
      db
        .prepare('INSERT INTO lead_notes (id, lead_id, user_id, message, created_at) SELECT ?, id, NULL, ?, ? FROM leads WHERE phone_key = ? AND closed_at IS NULL')
        .bind(nuevoId(), `${nombre} escaneó el QR del ${auto.label} y ${pidio}.${mensaje ? ` «${mensaje}»` : ''}`, t, key),
    );
  }
  if (cuando) {
    const nota = `La pidió el cliente al escanear el auto.${mensaje ? ` «${mensaje}»` : ''}`;
    // Si la vuelve a pedir para el mismo auto, se cambia la que ya tenía sin confirmar
    const ya = `SELECT q.id FROM appointments q WHERE q.car_id = ?1 AND q.client_phone = ?2 AND q.to_confirm = 1 AND q.status = 'agendada'`;
    s.push(
      db.prepare(`UPDATE appointments SET kind = ?3, starts_at = ?4, client_name = ?5, notes = ?6, seller_id = ?7, updated_at = ?8 WHERE id IN (${ya})`).bind(id, key, quiere, cuando, nombre, nota, asesor.id, t),
      db
        .prepare(
          `INSERT INTO appointments (id, kind, car_id, agency_id, client_name, client_phone, seller_id, starts_at, notes, created_by, created_at, updated_at, to_confirm)
           SELECT ?3, ?4, ?1, ?5, ?6, ?2, ?7, ?8, ?9, ?7, ?10, ?10, 1 WHERE NOT EXISTS (${ya})`,
        )
        .bind(id, key, nuevoId(), quiere, auto.agencia, nombre, asesor.id, cuando, nota, t),
    );
  }
  await db.batch(s);
  const lead = pide.info ? await db.prepare('SELECT id FROM leads WHERE phone_key = ? AND closed_at IS NULL').bind(key).first<{ id: string }>() : null;
  const dia = cuando && new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date(cuando));
  await avisar(c, [asesor.id], {
    kind: cuando ? 'cita' : 'seguimiento',
    title: `${nombre} ${quiere === 'info' ? 'quiere información' : quiere === 'prueba' ? 'quiere probar un auto' : 'pidió una cita'}`,
    body: `Escaneó el QR del ${auto.label}. ${cuando ? `Para el ${FECHA.format(new Date(cuando))}. Falta confirmarla.` : 'Llámale hoy.'}`,
    link: cuando ? `/citas?dia=${dia}` : `/prospectos/${lead?.id ?? ''}`,
  });
  return c.json({ ok: true }, 201);
});
