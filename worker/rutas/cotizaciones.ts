// Cotizaciones con crédito: el servidor hace la cuenta con las condiciones que puso Dirección.
import { Hono } from 'hono';
import { calcularCredito, CREDITO_INICIAL, type AjustesCredito } from '../../shared/operacion';
import { administraPersonal, alcanceTotal, esLinea } from '../../shared/roles';
import type { Cotizacion } from '../../shared/tipos';
import { misAgencias, veClientes } from '../alcance';
import { requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, entero, error, fmtPrecio, hoyMexico, nuevoId, texto } from '../util';
import { buscarCarro, evento, precioVigente, etiqueta } from './carros';
import { seguirCliente } from './prospectos';

export const cotizaciones = new Hono<App>();
cotizaciones.use('*', requiereSesion);
cotizaciones.use('*', async (c, next) => {
  if (!veClientes(c.var.user)) error(403, 'Las cotizaciones las hacen los asesores y los gerentes.');
  await next();
});

export async function leerCredito(db: D1Database): Promise<AjustesCredito> {
  const f = await db.prepare("SELECT value FROM settings WHERE key = 'credito'").first<{ value: string }>();
  try {
    return f ? { ...CREDITO_INICIAL, ...(JSON.parse(f.value) as Partial<AjustesCredito>) } : CREDITO_INICIAL;
  } catch {
    return CREDITO_INICIAL;
  }
}

const SELECT = `
  SELECT q.id, q.car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS car_label, c.version AS car_version, c.color AS car_color,
         c.condition AS car_condition, c.stock_number AS car_stock, c.mileage AS car_mileage, c.cover_photo_id AS car_cover,
         c.home_agency_id AS agency_id, ha.name AS agency_name, ha.phone AS agency_phone, q.client_name, q.client_phone, q.price, q.down, q.months, q.rate, q.fee_pct, q.monthly,
         q.valid_until, q.created_by, u.name AS seller_name, u.phone AS seller_phone, q.created_at
    FROM quotes q
    JOIN cars c ON c.id = q.car_id
    LEFT JOIN agencies ha ON ha.id = c.home_agency_id
    LEFT JOIN users u ON u.id = q.created_by`;

cotizaciones.get('/ajustes', async (c) => c.json({ ...(await leerCredito(c.env.DB)), puede_cambiar: alcanceTotal(c.var.user) }));

cotizaciones.put('/ajustes', async (c) => {
  if (!alcanceTotal(c.var.user)) error(403, 'Las condiciones de crédito las cambia Dirección o el gerente general.');
  const b = await c.req.json<Record<string, unknown>>();
  const num = (v: unknown, n: string, min: number, max: number) => {
    const x = typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.'));
    if (!Number.isFinite(x) || x < min || x > max) error(400, `${n} debe estar entre ${min} y ${max}`);
    return Math.round(x * 100) / 100;
  };
  const plazos = [...new Set((Array.isArray(b.plazos) ? b.plazos : []).map(Number))].filter((p) => Number.isInteger(p) && p >= 6 && p <= 84).sort((a, z) => a - z);
  if (!plazos.length) error(400, 'Elige al menos un plazo');
  const v: AjustesCredito = {
    tasa: num(b.tasa, 'La tasa anual', 0, 60),
    comision: num(b.comision, 'La comisión', 0, 10),
    enganche: num(b.enganche, 'El enganche mínimo', 0, 90),
    vigencia: num(b.vigencia, 'La vigencia', 1, 60),
    plazos,
  };
  await c.env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_by, updated_at) VALUES ('credito', ?, ?, ?)").bind(JSON.stringify(v), c.var.user.id, ahora()).run();
  return c.json({ ok: true });
});

cotizaciones.get('/', async (c) => {
  const mias = await misAgencias(c.env.DB, c.var.user);
  const linea = esLinea(c.var.user.area) ? c.var.user.area : null;
  const { results } = await c.env.DB.prepare(
    `${SELECT} WHERE q.created_by = ? OR (c.home_agency_id IN (SELECT value FROM json_each(?)) AND (? IS NULL OR c.condition = ?)) ORDER BY q.created_at DESC LIMIT 200`,
  )
    .bind(c.var.user.id, JSON.stringify(c.req.query('de') === 'mias' || !administraPersonal(c.var.user) ? [] : mias), linea, linea)
    .all<Cotizacion>();
  return c.json(results);
});

cotizaciones.get('/:id', async (c) => {
  const q = await c.env.DB.prepare(`${SELECT} WHERE q.id = ?`).bind(c.req.param('id')).first<Cotizacion>();
  if (!q) error(404, 'No se encontró esa cotización');
  const u = c.var.user;
  const jefe = administraPersonal(u) && (await misAgencias(c.env.DB, u)).includes(q.agency_id ?? '') && (!esLinea(u.area) || u.area === q.car_condition);
  if (q.created_by !== u.id && !jefe) error(403, 'Esa cotización la hizo otra persona. La ven ella y su gerente.');
  return c.json(q);
});

cotizaciones.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const carro = await buscarCarro(db, texto(b.car_id, 40) ?? '');
  if (carro.status === 'vendido') error(409, 'Ese auto ya está vendido.');
  const cliente = texto(b.client_name, 120);
  if (!cliente) error(400, 'Escribe el nombre del cliente');
  const a = await leerCredito(db);

  // El precio es el del auto. Otro precio solo lo cotiza quien pone precios.
  const lista = precioVigente(carro);
  const pedido = entero(b.price, 'El precio', 1, 100_000_000);
  let precio = lista;
  if (pedido !== null && pedido !== lista) {
    if (!u.permissions.includes('catalogo.gestionar') && !u.permissions.includes('carros.editar')) {
      error(403, lista === null ? 'Este auto todavía no tiene precio. Pídele a tu gerente que se lo ponga.' : `Este auto se ofrece en ${fmtPrecio(lista)}. Otro precio solo lo cotiza un gerente.`);
    }
    precio = pedido;
  }
  if (precio === null) error(409, 'Este auto todavía no tiene precio.');

  const plazo = entero(b.months, 'El plazo', 0, 84) ?? 0;
  if (plazo !== 0 && !a.plazos.includes(plazo)) error(400, 'Ese plazo no se ofrece');
  const enganche = plazo === 0 ? precio : (entero(b.down, 'El enganche', 0, precio) ?? 0);
  if (plazo !== 0 && enganche < Math.floor((precio * a.enganche) / 100)) error(400, `El enganche mínimo es ${a.enganche}%: ${fmtPrecio(Math.ceil((precio * a.enganche) / 100))}.`);
  if (plazo !== 0 && enganche >= precio) error(400, 'Con ese enganche ya no queda nada por financiar. Elige «De contado».');
  const r = calcularCredito({ precio, enganche, plazo, tasa: a.tasa, comision: a.comision });

  const id = nuevoId(16);
  const vence = new Date(Date.parse(`${hoyMexico()}T12:00:00Z`) + a.vigencia * 86_400_000).toISOString().slice(0, 10);
  // Si el auto está en oferta, la cotización no puede durar más que la oferta
  const hasta = precio === carro.sale_price && carro.promo_until && carro.promo_until < vence ? carro.promo_until : vence;
  await db.batch([
    db
      .prepare(
        `INSERT INTO quotes (id, car_id, client_name, client_phone, price, down, months, rate, fee_pct, monthly, valid_until, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, carro.id, cliente, texto(b.client_phone, 30), precio, r.enganche, plazo, a.tasa, a.comision, r.mensualidad, hasta, u.id, ahora()),
    evento(db, carro.id, u.id, 'cotizacion', plazo ? `Hizo una cotización a ${plazo} meses.` : 'Hizo una cotización de contado.'),
    ...(await seguirCliente(db, {
      nombre: cliente, tel: texto(b.client_phone, 30), asesor: u.id, carro: carro.id, etapa: 'negociando', quien: u.id, sigue: hoyMexico(),
      mensaje: `Se le cotizó el ${etiqueta(carro)}: ${plazo ? `${plazo} meses de ${fmtPrecio(r.mensualidad)}` : `de contado, ${fmtPrecio(precio)}`}.`,
    })),
  ]);
  return c.json({ id }, 201);
});
