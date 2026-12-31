import { TANQUE } from '../../shared/clientes';
import { avisarBuscados } from './prospectos';
import { Hono } from 'hono';
import { motivoNoCancelar, motivoNoConfirmar, motivoNoEstado, motivoNoLinea, motivoNoMarca, motivoNoPrecio, agregaAutos, motivoNoAlta, motivoNoFotos } from '../../shared/reglas';
import { administraPersonal, alcanceTotal } from '../../shared/roles';
import { clavePlacas, limpiarVin, vinDeTexto, type RespuestaCodigo } from '../../shared/vin';
import { normalizar } from '../../shared/texto';
import { CONDICIONES, ESTADOS_CARRO, type Carro, type Condicion, type EstadoCarro } from '../../shared/tipos';
import { modulosApagados } from '../ajustes';
import { eventoSinVenta, filtroEntregados, sinVenta, veVenta } from '../alcance';
import { exigir, requiereSesion, sesionDeFotos } from '../auth';
import { avisar, personalDe } from '../avisos';
import { borrarArchivos, claveMini, claveR2 } from '../fotos';
import type { App, Env, UsuarioSesion } from '../tipos';
import { datosDeVin } from '../vin';
import { ahora, hoyMexico, entero, error, fechaOpcional, fmtNumero, fmtPrecio, haceTexto, momentoRegistrado, notaSinSenal, nuevoId, texto } from '../util';

export const carros = new Hono<App>();
export const fotosPublicas = new Hono<App>();
export const reportes = new Hono<App>();
export const movimientos = new Hono<App>();
export const altasBajas = new Hono<App>();

export const MAX_FOTO = 1_800_000; // bytes; D1 permite valores de hasta ~2 MB
export { claveR2 };
const MAX_FOTOS_POR_CARRO = 12;
export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

// ---------------------------------------------------------------------------
// Consultas

export const SELECT_CARRO = `
  SELECT c.id, c.stock_number, c.vin, c.plates, c.brand, c.model, c.version, c.year, c.color,
         c.mileage, c.transmission, c.price, c.status, c.condition, c.notes, c.agency_id, a.name AS agency_name,
         c.home_agency_id, ha.name AS home_agency_name,
         c.published, c.sale_price, c.promo_text, c.promo_until, c.public_description,
         a.kind AS agency_kind, a.lat AS agency_lat, a.lng AS agency_lng,
         c.cover_photo_id, (SELECT pp.id FROM plate_photos pp WHERE pp.car_id = c.id) AS plates_photo_id, c.created_at, c.updated_at, c.created_by,
         c.seen_at, vu.name AS seen_by_name, va.name AS seen_agency_name,
         c.reserved_by, ru.name AS reserved_by_name, c.reserved_for, c.reserved_until, c.sold_by, so.name AS sold_by_name, c.sold_at,
         c.sold_price, c.delivered_at, c.spot, c.key_holder_id, kh.name AS key_holder_name, c.key_place, c.key_at,
         pm.id AS p_id, pm.seller_id AS p_seller_id, pu.name AS p_seller_name, pm.out_at AS p_out_at,
         (SELECT COUNT(*) FROM reports r WHERE r.car_id = c.id AND r.status = 'abierto') AS reportes_abiertos,
         m.id AS t_id, m.to_agency_id AS t_to_agency_id, ta.name AS t_to_agency_name,
         ta.kind AS t_to_agency_kind, ta.lat AS t_to_agency_lat, ta.lng AS t_to_agency_lng,
         fa.name AS t_from_agency_name, m.driver_id AS t_driver_id,
         COALESCE(du.name, m.driver_name) AS t_driver_name, m.started_at AS t_started_at,
         m.started_by AS t_started_by_id, su.name AS t_started_by_name, m.notes AS t_notes, m.transfer AS t_transfer
    FROM cars c
    LEFT JOIN agencies a  ON a.id = c.agency_id
    LEFT JOIN agencies ha ON ha.id = c.home_agency_id
    LEFT JOIN movements m ON m.id = c.transit_id
    LEFT JOIN agencies ta ON ta.id = m.to_agency_id
    LEFT JOIN agencies fa ON fa.id = m.from_agency_id
    LEFT JOIN users du    ON du.id = m.driver_id
    LEFT JOIN users su    ON su.id = m.started_by
    LEFT JOIN users vu    ON vu.id = c.seen_by
    LEFT JOIN agencies va ON va.id = c.seen_agency_id
    LEFT JOIN users ru    ON ru.id = c.reserved_by
    LEFT JOIN users so    ON so.id = c.sold_by
    LEFT JOIN users kh    ON kh.id = c.key_holder_id
    LEFT JOIN appointments pm ON pm.car_id = c.id AND pm.status = 'en_prueba'
    LEFT JOIN users pu    ON pu.id = pm.seller_id`;

export type FilaCarro = Omit<Carro, 'transito' | 'prueba'> & {
  p_id: string | null;
  p_seller_id: string;
  p_seller_name: string;
  p_out_at: string;
  created_by: string | null;
  t_id: string | null;
  t_to_agency_id: string;
  t_to_agency_name: string;
  t_to_agency_kind: Carro['agency_kind'] & string;
  t_to_agency_lat: number | null;
  t_to_agency_lng: number | null;
  t_from_agency_name: string | null;
  t_driver_id: string | null;
  t_driver_name: string | null;
  t_started_at: string;
  t_started_by_id: string | null;
  t_started_by_name: string | null;
  t_notes: string | null;
  t_transfer: number | null;
};

export function aCarro(f: FilaCarro): Carro {
  const {
    t_id,
    t_to_agency_id,
    t_to_agency_name,
    t_to_agency_kind,
    t_to_agency_lat,
    t_to_agency_lng,
    t_from_agency_name,
    t_driver_id,
    t_driver_name,
    t_started_at,
    t_started_by_id,
    t_started_by_name,
    t_notes,
    t_transfer,
    p_id,
    p_seller_id,
    p_seller_name,
    p_out_at,
    created_by: _cb,
    ...resto
  } = f;
  return {
    ...resto,
    prueba: p_id ? { id: p_id, seller_id: p_seller_id, seller_name: p_seller_name, out_at: p_out_at } : null,
    transito: t_id
      ? {
          id: t_id,
          to_agency_id: t_to_agency_id,
          to_agency_name: t_to_agency_name,
          to_agency_kind: t_to_agency_kind,
          to_agency_lat: t_to_agency_lat,
          to_agency_lng: t_to_agency_lng,
          from_agency_name: t_from_agency_name,
          driver_id: t_driver_id,
          driver_name: t_driver_name,
          started_at: t_started_at,
          started_by_id: t_started_by_id,
          started_by_name: t_started_by_name,
          notes: t_notes,
          transfer: !!t_transfer,
        }
      : null,
  };
}

export function etiqueta(c: { brand: string; model: string; year: number | null }): string {
  return [c.brand, c.model, c.year ?? ''].join(' ').trim();
}

export function textoBusqueda(c: Record<string, unknown>): string {
  const partes = [c.brand, c.model, c.version, c.year, c.color, c.plates, c.vin, c.stock_number, c.transmission, c.condition, c.notes]
    .filter((x) => x !== null && x !== undefined && x !== '')
    .join(' ');
  const n = normalizar(partes);
  // Variante sin guiones ni puntos para que "ABC-123" y "abc123" coincidan
  return `${n} ${n.replace(/[-.]/g, '')}`;
}

export async function buscarCarro(db: D1Database, id: string): Promise<FilaCarro> {
  const f = await db.prepare(`${SELECT_CARRO} WHERE c.id = ? AND c.deleted_at IS NULL`).bind(id).first<FilaCarro>();
  if (!f) error(404, 'No se encontró ese carro. Puede que lo hayan eliminado.');
  return f;
}

export async function nombreAgencia(db: D1Database, id: string): Promise<string> {
  const a = await db.prepare('SELECT name FROM agencies WHERE id = ? AND active = 1').bind(id).first<{ name: string }>();
  if (!a) error(400, 'La agencia elegida no existe o está desactivada');
  return a.name;
}

/**
 * La agencia responsable de un carro debe ser una agencia o bodega activa. Con `carro`, revisa también la marca:
 * un auto nuevo solo puede ser de una agencia de su marca.
 */
export async function agenciaResponsable(db: D1Database, id: string, carro?: { condition: string; brand: string | null }): Promise<string> {
  const a = await db
    .prepare("SELECT name, brand FROM agencies WHERE id = ? AND active = 1 AND kind IN ('agencia', 'bodega')")
    .bind(id)
    .first<{ name: string; brand: string | null }>();
  if (!a) error(400, 'La agencia responsable debe ser una agencia o bodega activa');
  if (carro) {
    const m = motivoNoMarca(carro, a);
    if (m) error(400, m);
  }
  return a.name;
}

export function evento(db: D1Database, carId: string, userId: string | null, type: string, message: string) {
  return db
    .prepare('INSERT INTO car_events (id, car_id, user_id, type, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(nuevoId(), carId, userId, type, message, ahora());
}

/** Entra a la primera etapa de preparación. */
export const empezarPreparacion = (db: D1Database, carId: string, userId: string, t: string, etapa = 'recepcion') =>
  db.prepare('INSERT INTO prep_steps (id, car_id, stage, entered_at, entered_by) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), carId, etapa, t, userId);

/** Ejecuta un lote atómico y convierte los choques con las reglas de la base en mensajes claros. */
export async function lote(db: D1Database, sentencias: D1PreparedStatement[], explicar: (tipo: 'carro' | 'chofer' | 'cerrado' | 'reporte') => Promise<never>) {
  try {
    return await db.batch(sentencias);
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    if (m.includes('TRASLADO_CERRADO')) return explicar('cerrado');
    if (/UNIQUE constraint failed: movements\.driver_id/i.test(m)) return explicar('chofer');
    if (/UNIQUE constraint failed: movements\.car_id/i.test(m)) return explicar('carro');
    if (/UNIQUE constraint failed: reports/i.test(m)) return explicar('reporte');
    throw e;
  }
}

/** Mensaje que explica quién cerró un traslado, para quien llegó tarde. */
async function explicarCierre(db: D1Database, movId: string): Promise<never> {
  const m = await db
    .prepare(
      `SELECT m.status, m.closed_at, u.name AS quien, ta.name AS destino
         FROM movements m LEFT JOIN users u ON u.id = m.closed_by LEFT JOIN agencies ta ON ta.id = m.to_agency_id
        WHERE m.id = ?`,
    )
    .bind(movId)
    .first<{ status: string; closed_at: string | null; quien: string | null; destino: string }>();
  if (!m || m.status === 'transito') error(409, 'El traslado cambió mientras lo registrabas. Revisa la información y vuelve a intentar.');
  const que = m.status === 'entregado' ? `confirmó la llegada a ${m.destino}` : 'canceló el traslado';
  error(409, `Alguien se adelantó: ${m.quien ?? 'otra persona'} ya ${que} ${m.closed_at ? haceTexto(m.closed_at) : ''}. Ya está actualizado.`);
}

/** Traslado abierto de una persona (si lo tiene). */
async function trasladoDeChofer(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT c.brand, c.model, c.year, c.plates, ta.name AS destino, su.name AS registro, m.started_at
         FROM movements m
         JOIN cars c ON c.id = m.car_id
         JOIN agencies ta ON ta.id = m.to_agency_id
         LEFT JOIN users su ON su.id = m.started_by
        WHERE m.driver_id = ? AND m.status = 'transito' LIMIT 1`,
    )
    .bind(userId)
    .first<{ brand: string; model: string; year: number | null; plates: string | null; destino: string; registro: string | null; started_at: string }>();
}

export const NOMBRE_ESTADO = Object.fromEntries(ESTADOS_CARRO.map((e) => [e.valor, e.nombre])) as Record<EstadoCarro, string>;
const NOMBRE_CONDICION = Object.fromEntries(CONDICIONES.map((e) => [e.valor, e.nombre])) as Record<Condicion, string>;

function estadoValido(v: unknown): EstadoCarro {
  const s = String(v ?? 'disponible');
  if (!(s in NOMBRE_ESTADO)) error(400, 'Estado inválido');
  return s as EstadoCarro;
}

function condicionValida(v: unknown): Condicion {
  const s = String(v ?? 'seminuevo');
  if (!(s in NOMBRE_CONDICION)) error(400, 'Tipo inválido (nuevo o seminuevo)');
  return s as Condicion;
}

/** Placas en mayúsculas; un guion o «N/A» no son placas. */
function placas(v: unknown): string | null {
  const p = texto(v, 20)?.toUpperCase() ?? null;
  return clavePlacas(p).length >= 4 ? p : null;
}

/** Condición SQL: el auto (alias c) no tiene placas escritas ni su foto. */
export const SIN_PLACAS = "c.condition = 'seminuevo' AND c.plates IS NULL AND NOT EXISTS (SELECT 1 FROM plate_photos pp WHERE pp.car_id = c.id)";

type Repetido = { id: string; vin: string | null; plates: string | null; brand: string; model: string; year: number | null; color: string | null; agency_name: string | null };
/** El auto que ya está en el inventario con ese VIN o esas placas, como sea que se hayan escrito. */
export async function buscarRepetido(db: D1Database, vin: string | null, plates: string | null, menos = ''): Promise<Repetido | null> {
  const v = limpiarVin(vin);
  const p = clavePlacas(plates);
  if (!v && !p) return null;
  return db
    .prepare(
      `SELECT c.id, c.vin, c.plates, c.brand, c.model, c.year, c.color, a.name AS agency_name FROM cars c LEFT JOIN agencies a ON a.id = c.agency_id
        WHERE c.deleted_at IS NULL AND c.delivered_at IS NULL AND c.id != ?3 AND ((?1 != '' AND ${limpio('c.vin')} = ?1) OR (?2 != '' AND ${limpio('c.plates')} = ?2))
        ORDER BY (${limpio('c.vin')} = ?1) DESC LIMIT 1`,
    )
    .bind(v, p, menos)
    .first<Repetido>();
}
/** Un VIN o unas placas sin espacios, guiones ni puntos, para comparar en SQL. */
export const limpio = (campo: string) => `REPLACE(REPLACE(REPLACE(UPPER(COALESCE(${campo}, '')), '-', ''), ' ', ''), '.', '')`;
const motivoRepetido = (r: Repetido, vin: string | null) =>
  `Ya hay un auto con ${vin && limpiarVin(r.vin) === limpiarVin(vin) ? 'ese número de serie' : 'esas placas'}: ${etiqueta(r)}${r.agency_name ? `, en ${r.agency_name}` : ''}. Es el mismo auto: abre su ficha en vez de darlo de alta otra vez.`;

/** Foto que llega dentro de un formulario, en base64. */
function fotoDeTexto(v: unknown): ArrayBuffer | null {
  if (typeof v !== 'string' || !v) return null;
  if (v.length > MAX_FOTO * 1.4) error(413, 'La foto es demasiado grande');
  let b: Uint8Array;
  try {
    b = Uint8Array.from(atob(v), (x) => x.charCodeAt(0));
  } catch {
    error(400, 'La foto de las placas no se pudo leer');
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) error(415, 'La foto de las placas debe ser JPG');
  return b.buffer as ArrayBuffer;
}

/** Guarda la foto de las placas (una por auto: la nueva reemplaza a la anterior). */
async function guardarFotoPlacas(env: Env, carId: string, datos: ArrayBuffer, mime: string, quien: string) {
  const id = nuevoId(24);
  if (env.FOTOS) await env.FOTOS.put(claveR2(id), datos, { httpMetadata: { contentType: mime } });
  return {
    id,
    sentencias: [
      env.DB.prepare('DELETE FROM plate_photos WHERE car_id = ?').bind(carId),
      env.DB
        .prepare('INSERT INTO plate_photos (id, car_id, mime, data, size, created_by, created_at, r2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, carId, mime, env.FOTOS ? new ArrayBuffer(0) : datos, datos.byteLength, quien, ahora(), env.FOTOS ? 1 : 0),
    ],
  };
}

/** Lee y valida los campos editables de un carro. */
export function camposCarro(b: Record<string, unknown>) {
  const brand = texto(b.brand, 60);
  const model = texto(b.model, 80);
  if (!brand) error(400, 'Escribe la marca');
  if (!model) error(400, 'Escribe el modelo');
  const year = entero(b.year, 'El año', 1950, new Date().getFullYear() + 2);
  return {
    stock_number: texto(b.stock_number, 40),
    vin: limpiarVin(texto(b.vin, 40)) || null,
    plates: placas(b.plates),
    brand,
    model,
    version: texto(b.version, 80),
    year,
    color: texto(b.color, 40),
    mileage: entero(b.mileage, 'El kilometraje', 0, 3_000_000),
    transmission: texto(b.transmission, 30),
    price: entero(b.price, 'El precio', 0, 100_000_000),
    status: estadoValido(b.status),
    condition: condicionValida(b.condition),
    notes: texto(b.notes, 3000),
  };
}

const ETIQUETAS: Record<string, string> = {
  stock_number: 'No. inventario',
  vin: 'VIN',
  plates: 'placas',
  brand: 'marca',
  model: 'modelo',
  version: 'versión',
  year: 'año',
  color: 'color',
  mileage: 'kilometraje',
  transmission: 'transmisión',
  price: 'precio',
  notes: 'notas',
};

// ---------------------------------------------------------------------------
// Fotos (lectura pública con identificador imposible de adivinar, para usar en <img>)

fotosPublicas.get('/:id', async (c) => {
  const id = c.req.param('id');
  // ?chica=1: la versión de las listas, si la hay
  const chica = c.req.query('chica') === '1';
  const f = await c.env.DB.prepare(
    `SELECT mime, data, r2, 0 AS privada, mini, mini_size, only_mini FROM photos WHERE id = ?1
     UNION ALL SELECT mime, data, r2, 1, NULL, 0, 0 FROM appraisal_photos WHERE id = ?1
     UNION ALL SELECT mime, data, r2, 1, NULL, 0, 0 FROM damage_photos WHERE id = ?1
     UNION ALL SELECT mime, data, r2, 1, NULL, 0, 0 FROM plate_photos WHERE id = ?1`,
  )
    .bind(id)
    .first<{ mime: string; data: ArrayBuffer | number[]; r2: number; privada: number; mini: ArrayBuffer | number[] | null; mini_size: number; only_mini: number }>();
  // Placas, golpes y avalúos: solo el personal con su sesión abierta. Se contesta igual que si no existiera.
  if (!f || (f.privada && !(await sesionDeFotos(c)))) return c.text('No encontrada', 404);
  const cabeceras = { 'Content-Type': f.mime, 'Cache-Control': f.privada ? 'private, max-age=3600' : f.mini_size || f.only_mini ? 'public, max-age=31536000, immutable' : 'public, max-age=86400' };
  const conMini = f.only_mini || (chica && f.mini_size > 0);
  if (f.r2) {
    const archivo = await c.env.FOTOS?.get(conMini ? claveMini(id) : claveR2(id));
    if (!archivo) return c.text('No encontrada', 404);
    return new Response(archivo.body, { headers: cabeceras });
  }
  return new Response(new Uint8Array(conMini && f.mini ? f.mini : f.data), { headers: cabeceras });
});

// ---------------------------------------------------------------------------
// Rutas con sesión

carros.use('*', requiereSesion);
reportes.use('*', requiereSesion);
movimientos.use('*', requiereSesion);
altasBajas.use('*', requiereSesion);

/** ¿Este auto ya está? Con lo que leyó la cámara o se escribió: VIN, placas o número de inventario. */
carros.get('/por-codigo', async (c) => {
  const db = c.env.DB;
  const leido = texto(c.req.query('q'), 200);
  if (!leido) error(400, 'Escanea o escribe el número de serie o las placas');
  const vin = vinDeTexto(leido);
  const clave = vin ?? clavePlacas(leido);
  // Las placas de México tienen de 5 a 7 letras y números mezclados
  const tipo = vin ? 'vin' : /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{5,7}$/.test(clave) ? 'placas' : 'otro';
  const r =
    (await buscarRepetido(db, vin, vin ? null : clave)) ??
    (vin
      ? null
      : await db
          .prepare(
            `SELECT c.id, c.vin, c.plates, c.brand, c.model, c.year, c.color, a.name AS agency_name FROM cars c LEFT JOIN agencies a ON a.id = c.agency_id
              WHERE c.deleted_at IS NULL AND c.delivered_at IS NULL AND ${limpio('c.stock_number')} = ? LIMIT 1`,
          )
          .bind(clave)
          .first<Repetido>());
  if (r) return c.json({ tipo, codigo: vin ?? leido.toUpperCase(), carro: { id: r.id, label: etiqueta(r), color: r.color, agency_name: r.agency_name, plates: r.plates, vin: r.vin }, antes: false, datos: null } satisfies RespuestaCodigo);
  const antes = tipo !== 'otro' && !!(await db.prepare(`SELECT 1 FROM cars c WHERE ${limpio(vin ? 'c.vin' : 'c.plates')} = ? LIMIT 1`).bind(clave).first());
  return c.json({ tipo, codigo: vin ?? leido.toUpperCase(), carro: null, antes, datos: vin ? await datosDeVin(db, vin) : null } satisfies RespuestaCodigo);
});

carros.get('/', async (c) => {
  const q = c.req.query('q') ?? '';
  const agencia = c.req.query('agencia');
  const estado = c.req.query('estado') ?? 'activos';
  const ubicacion = c.req.query('ubicacion'); // 'transito' | 'revisar'
  const tipo = c.req.query('tipo'); // 'nuevo' | 'seminuevo'

  const where = ['c.deleted_at IS NULL'];
  const params: unknown[] = [];

  const tokens = normalizar(q)
    .split(' ')
    .map((t) => t.replace(/[-.]/g, ''))
    .filter(Boolean)
    .slice(0, 8);
  for (const t of tokens) {
    where.push("c.search_text LIKE ? ESCAPE '\\'");
    params.push(`%${t.replace(/[\\%_]/g, (m) => '\\' + m)}%`);
  }
  if (agencia) {
    // Un auto ya entregado a su dueño no está en ningún patio
    where.push('c.agency_id = ? AND c.transit_id IS NULL AND c.delivered_at IS NULL');
    params.push(agencia);
  }
  const de = c.req.query('de');
  if (de) {
    where.push('c.home_agency_id = ?');
    params.push(de);
  }
  if (ubicacion === 'transito') where.push('c.transit_id IS NOT NULL');
  if (ubicacion === 'fuera') where.push('(c.transit_id IS NOT NULL OR c.agency_id IS NOT c.home_agency_id)');
  if (ubicacion === 'revisar') where.push("c.id IN (SELECT car_id FROM reports WHERE status = 'abierto')");
  if (tipo) {
    where.push('c.condition = ?');
    params.push(condicionValida(tipo));
  }
  // Datos por completar
  const falta = c.req.query('falta');
  if (falta === 'foto') where.push('c.cover_photo_id IS NULL');
  if (falta === 'precio') where.push('c.price IS NULL');
  if (falta === 'placas') where.push(SIN_PLACAS);
  // Apartados cuya fecha ya pasó
  if (c.req.query('apartado') === 'vencido') {
    where.push("c.status = 'apartado' AND c.reserved_until IS NOT NULL AND c.reserved_until < ?");
    params.push(hoyMexico());
  }
  // Antigüedad: días desde que se dio de alta
  const dias = Number(c.req.query('dias') ?? 0);
  if (dias > 0) {
    where.push('c.created_at <= ?');
    params.push(new Date(Date.now() - dias * 86_400_000).toISOString());
  }
  const llaves = c.req.query('llaves');
  if (llaves) {
    where.push('c.key_holder_id = ?');
    params.push(llaves === 'mias' ? c.var.user.id : llaves);
  }
  if (estado === 'activos') where.push("c.status != 'vendido'");
  else if (estado === 'por_entregar') where.push("c.status = 'vendido' AND c.delivered_at IS NULL");
  else if (estado !== 'todos') {
    where.push('c.status = ?');
    params.push(estadoValido(estado));
  }

  const entregados = filtroEntregados(c.var.user);
  where.push(entregados.sql);
  params.push(...entregados.params);

  // Placas, VIN o número de inventario: primero el que coincide exacto, luego el que empieza (o el VIN que termina) así
  const junto = tokens.join('').toUpperCase();
  const codigo = /^[A-Z0-9]{3,17}$/.test(junto) && /\d|^[A-Z]{3}$/.test(junto) ? junto : '';
  const SOLO = (col: string) => `UPPER(REPLACE(REPLACE(COALESCE(${col}, ''), '-', ''), ' ', ''))`;

  const { results } = await c.env.DB.prepare(
    `${SELECT_CARRO} WHERE ${where.join(' AND ')}
      ORDER BY (c.delivered_at IS NOT NULL),${codigo ? ` CASE WHEN ? IN (${SOLO('c.plates')}, ${SOLO('c.vin')}, ${SOLO('c.stock_number')}) THEN 0 WHEN ${SOLO('c.plates')} LIKE ? OR ${SOLO('c.vin')} LIKE ? THEN 1 ELSE 2 END,` : ''}
               (c.transit_id IS NOT NULL) DESC, c.updated_at DESC LIMIT ?`,
  )
    .bind(...params, ...(codigo ? [codigo, `${codigo}%`, `%${codigo}`] : []), Math.min(Math.max(Number(c.req.query('limite')) || 300, 1), 1000))
    .all<FilaCarro>();
  return c.json(results.map((f) => sinVenta(c.var.user, aCarro(f))));
});

carros.get('/:id', async (c) => {
  const id = c.req.param('id');
  const f = await buscarCarro(c.env.DB, id);
  const [fotos, historial, avisos, creador] = await Promise.all([
    c.env.DB.prepare('SELECT id, created_at FROM photos WHERE car_id = ? ORDER BY created_at').bind(id).all(),
    c.env.DB.prepare(
      `SELECT e.id, e.type, e.message, e.created_at, e.user_id, u.name AS user_name
         FROM car_events e LEFT JOIN users u ON u.id = e.user_id
        WHERE e.car_id = ? ORDER BY e.created_at DESC LIMIT 200`,
    )
      .bind(id)
      .all(),
    c.env.DB.prepare(
      `SELECT r.id, r.agency_id, a.name AS agency_name, r.notes, r.status, r.created_by, cu.name AS created_by_name,
              r.created_at, ru.name AS resolved_by_name, r.resolved_at, r.resolution
         FROM reports r
         LEFT JOIN agencies a ON a.id = r.agency_id
         LEFT JOIN users cu ON cu.id = r.created_by
         LEFT JOIN users ru ON ru.id = r.resolved_by
        WHERE r.car_id = ? ORDER BY (r.status = 'abierto') DESC, r.created_at DESC LIMIT 30`,
    )
      .bind(id)
      .all(),
    f.created_by
      ? c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(f.created_by).first<{ name: string }>()
      : null,
  ]);
  const guarda = await c.env.DB.prepare('SELECT keep_files FROM cars WHERE id = ?').bind(id).first<{ keep_files: number }>();
  const ve = veVenta(c.var.user, f);
  return c.json({
    ...sinVenta(c.var.user, aCarro(f)),
    fotos: fotos.results,
    historial: (historial.results as { type: string; message: string; user_id: string }[]).map((e) => eventoSinVenta(c.var.user, ve, e)),
    reportes: avisos.results,
    created_by_name: creador?.name ?? null,
    created_by_id: f.created_by,
    no_borrar: !!guarda?.keep_files,
  });
});

/** Quien es de una línea (nuevos o seminuevos) solo administra carros de esa línea. */
export function exigirLinea(c: { var: { user: { area: string | null } } }, condicion: string, accion: string) {
  const m = motivoNoLinea(c.var.user, condicion, accion);
  if (m) error(403, m);
}

/** Subir fotos: quien agrega o edita autos de esa línea, o el asesor al auto que él mismo agregó. */
function exigirFotos(u: UsuarioSesion, carro: FilaCarro) {
  const m = motivoNoFotos(u, { condition: carro.condition, created_by_id: carro.created_by });
  if (m) error(403, m);
}

carros.post('/', async (c) => {
  const u = c.var.user;
  if (!agregaAutos(u.permissions)) error(403, 'Los autos los agregan los asesores, los valuadores y los gerentes.');
  const b = await c.req.json<Record<string, unknown>>();
  const campos = camposCarro(b);
  const agencyId = texto(b.agency_id, 40);
  if (!agencyId) error(400, 'Elige en qué agencia está el carro');
  const agencia = await nombreAgencia(c.env.DB, agencyId);
  const lugar = await c.env.DB.prepare('SELECT kind FROM agencies WHERE id = ?').bind(agencyId).first<{ kind: string }>();
  const homeId = texto(b.home_agency_id, 40) ?? (lugar?.kind === 'agencia' || lugar?.kind === 'bodega' ? agencyId : c.var.user.agency_id);
  if (!homeId) error(400, 'Elige de qué agencia es el carro');
  const no = motivoNoAlta(u, { condition: campos.condition, agency_id: agencyId, home_agency_id: homeId });
  if (no) error(403, no);
  const esAsesor = !u.permissions.includes('carros.agregar');
  // Apartar y vender llevan cliente y fecha: un asesor lo hace desde la ficha
  if (esAsesor && campos.status !== 'disponible') error(400, 'Agrégalo como disponible. Después lo apartas o lo vendes desde su ficha.');
  await agenciaResponsable(c.env.DB, homeId, campos);

  // El mismo VIN o las mismas placas son el mismo auto
  const dup = await buscarRepetido(c.env.DB, campos.vin, campos.plates);
  if (dup) error(409, motivoRepetido(dup, campos.vin));
  // Para saber que es ese auto: sus placas, escritas o en foto. Un nuevo puede no tenerlas todavía, y entonces va su VIN.
  const foto = fotoDeTexto(b.plates_photo);
  if (!campos.plates && !foto) {
    if (campos.condition === 'seminuevo') error(400, 'Escribe las placas o toma una foto de ellas. Sin eso no se puede dar de alta un seminuevo.');
    if (b.sin_placas !== true) error(400, 'Escribe las placas, toma una foto de ellas o marca que todavía no tiene.');
    if (!campos.vin) error(400, 'Si todavía no tiene placas, escribe o escanea su número de serie.');
  }

  const id = nuevoId();
  const t = ahora();
  const fp = foto && (await guardarFotoPlacas(c.env, id, foto, 'image/jpeg', c.var.user.id));
  const alta = [
    c.env.DB.prepare(
      `INSERT INTO cars (id, stock_number, vin, plates, brand, model, version, year, color, mileage, transmission,
                         price, status, condition, notes, agency_id, home_agency_id, search_text, created_by, created_at, updated_at)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM cars o WHERE o.deleted_at IS NULL AND o.delivered_at IS NULL AND ((? != '' AND ${limpio('o.vin')} = ?) OR (? != '' AND ${limpio('o.plates')} = ?)))`,
    ).bind(
      id,
      campos.stock_number,
      campos.vin,
      campos.plates,
      campos.brand,
      campos.model,
      campos.version,
      campos.year,
      campos.color,
      campos.mileage,
      campos.transmission,
      campos.price,
      campos.status,
      campos.condition,
      campos.notes,
      agencyId,
      homeId,
      textoBusqueda(campos),
      c.var.user.id,
      t,
      t,
      ...[limpiarVin(campos.vin), clavePlacas(campos.plates)].flatMap((x) => [x, x]),
    ),
    evento(c.env.DB, id, c.var.user.id, 'creado', `Dio de alta el carro (${NOMBRE_CONDICION[campos.condition].toLowerCase()}) en ${agencia}.`),
    // Un seminuevo recién llegado empieza su preparación (si la agencia la usa)
    ...(campos.condition === 'seminuevo' && b.listo !== true && (campos.status === 'disponible' || campos.status === 'taller') && !(await modulosApagados(c.env.DB)).includes('preparacion')
      ? [empezarPreparacion(c.env.DB, id, c.var.user.id, t)]
      : []),
    ...(fp ? fp.sentencias : []),
  ];
  try {
    await c.env.DB.batch(alta);
  } catch (e) {
    if (fp) await c.env.FOTOS?.delete(claveR2(fp.id)).catch(() => {});
    // Dos personas dando de alta el mismo auto a la vez: la segunda no se inserta y su historial falla completo
    const otro = /FOREIGN KEY/i.test(String((e as Error)?.message ?? e)) ? await buscarRepetido(c.env.DB, campos.vin, campos.plates) : null;
    if (otro) error(409, motivoRepetido(otro, campos.vin));
    throw e;
  }
  await avisarBuscados(c, [id]);
  // Lo que agrega un asesor lo revisa quien valúa o su gerente
  if (esAsesor) {
    await avisar(c, await personalDe(c.env.DB, homeId, 'carros.agregar', { linea: campos.condition, menos: u.id }), {
      kind: 'foto',
      title: `${u.name} agregó el ${etiqueta(campos)}`,
      body: `Está en ${agencia}. Revisa que sus datos y su precio estén bien.`,
      link: `/carros/${id}`,
    });
  }
  return c.json({ id }, 201);
});

carros.put('/:id', async (c) => {
  exigir(c, 'carros.editar');
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  exigirLinea(c, antes.condition, 'editar');
  const b = await c.req.json<Record<string, unknown>>();
  const campos = camposCarro({ ...antes, ...b });
  exigirLinea(c, campos.condition, 'pasar carros a');
  if (campos.status !== antes.status) {
    const m = motivoNoEstado(c.var.user, antes, campos.status);
    if (m) error(403, m);
    noVenderEnMovimiento(antes, campos.status);
  }

  if (campos.vin !== antes.vin || campos.plates !== antes.plates) {
    const dup = await buscarRepetido(c.env.DB, campos.vin !== antes.vin ? campos.vin : null, campos.plates !== antes.plates ? campos.plates : null, id);
    if (dup) error(409, motivoRepetido(dup, campos.vin));
  }
  if (campos.condition === 'seminuevo' && antes.plates && !campos.plates && !antes.plates_photo_id) error(400, 'No se pueden borrar las placas de un seminuevo. Si están mal, escribe las correctas o sube su foto.');

  const cambios: string[] = [];
  for (const [k, v] of Object.entries(campos)) {
    if (k === 'status') continue;
    const viejo = (antes as unknown as Record<string, unknown>)[k];
    if ((viejo ?? null) !== (v ?? null)) {
      if (k === 'price') cambios.push(`precio ${fmtPrecio(viejo as number | null)} → ${fmtPrecio(v as number | null)}`);
      else if (k === 'mileage') cambios.push(`kilometraje ${fmtNumero(viejo as number | null)} → ${fmtNumero(v as number | null)} km`);
      else if (k === 'notes') cambios.push('notas');
      else if (k === 'condition') cambios.push(`tipo ${NOMBRE_CONDICION[viejo as Condicion] ?? '—'} → ${NOMBRE_CONDICION[v as Condicion]}`);
      else cambios.push(`${ETIQUETAS[k]} "${viejo ?? '—'}" → "${v ?? '—'}"`);
    }
  }

  const sentencias: D1PreparedStatement[] = [];
  if (campos.status !== antes.status) {
    sentencias.push(
      evento(c.env.DB, id, c.var.user.id, 'estado', `Cambió el estado: ${NOMBRE_ESTADO[antes.status]} → ${NOMBRE_ESTADO[campos.status]}.`),
      ...datosVenta(c.env.DB, antes, campos.status, c.var.user.id),
    );
  }
  if (cambios.length) {
    sentencias.push(evento(c.env.DB, id, c.var.user.id, 'editado', `Editó ${cambios.join(', ')}.`));
  }

  // Corrección manual de ubicación (solo si no va en tránsito)
  let agencyId = antes.agency_id;
  const nuevaAgencia = texto(b.agency_id, 40);
  if (nuevaAgencia && nuevaAgencia !== antes.agency_id) {
    if (antes.t_id) error(409, 'El carro va en tránsito. Confirma la llegada o cancela la salida antes de corregir su ubicación.');
    if (antes.p_id) error(409, `El carro anda en una prueba de manejo con ${antes.p_seller_name}. Registra su regreso antes de corregir su ubicación.`);
    const nombre = await nombreAgencia(c.env.DB, nuevaAgencia);
    agencyId = nuevaAgencia;
    sentencias.push(
      evento(c.env.DB, id, c.var.user.id, 'ubicacion', `Corrigió la ubicación a mano: ${antes.agency_name ?? '—'} → ${nombre}.`),
      // El cajón era del patio anterior
      c.env.DB.prepare('UPDATE cars SET spot = NULL WHERE id = ?').bind(id),
    );
  }

  let homeId = antes.home_agency_id;
  const nuevaHome = texto(b.home_agency_id, 40);
  // Si cambia la marca, el tipo o la agencia responsable, la agencia debe vender esa marca (autos nuevos)
  if (homeId && (!nuevaHome || nuevaHome === antes.home_agency_id) && (campos.brand !== antes.brand || campos.condition !== antes.condition)) {
    await agenciaResponsable(c.env.DB, homeId, campos);
  }
  if (nuevaHome && nuevaHome !== antes.home_agency_id) {
    const nombre = await agenciaResponsable(c.env.DB, nuevaHome, campos);
    homeId = nuevaHome;
    sentencias.push(
      evento(c.env.DB, id, c.var.user.id, 'traspaso', `Cambió la agencia responsable: ${antes.home_agency_name ?? '—'} → ${nombre}.`),
    );
  }

  if (!sentencias.length) return c.json({ ok: true, sinCambios: true });

  sentencias.unshift(
    c.env.DB.prepare(
      `UPDATE cars SET stock_number = ?, vin = ?, plates = ?, brand = ?, model = ?, version = ?, year = ?, color = ?,
                       mileage = ?, transmission = ?, price = ?, status = ?, condition = ?, notes = ?, agency_id = ?,
                       home_agency_id = ?, search_text = ?, updated_at = ?
        WHERE id = ?`,
    ).bind(
      campos.stock_number,
      campos.vin,
      campos.plates,
      campos.brand,
      campos.model,
      campos.version,
      campos.year,
      campos.color,
      campos.mileage,
      campos.transmission,
      campos.price,
      campos.status,
      campos.condition,
      campos.notes,
      agencyId,
      homeId,
      textoBusqueda(campos),
      ahora(),
      id,
    ),
  );
  await c.env.DB.batch(sentencias);
  return c.json({ ok: true });
});

/** Fecha corta para los mensajes: «12 dic». */
const FECHA_CORTA = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fechaCorta = (d: string) => FECHA_CORTA.format(new Date(`${d}T12:00:00Z`));

/** Precio al que se ofrece hoy: el de oferta si está vigente, o el normal. */
export function precioVigente(c: Pick<Carro, 'price' | 'sale_price' | 'promo_until'>): number | null {
  const vigente = !c.promo_until || c.promo_until >= hoyMexico();
  return vigente && c.sale_price !== null && c.price !== null && c.sale_price < c.price ? c.sale_price : c.price;
}

/** Un auto que anda en la calle no se puede marcar como vendido. */
function noVenderEnMovimiento(antes: FilaCarro, nuevo: EstadoCarro) {
  if (nuevo !== 'vendido') return;
  if (antes.t_id) error(409, 'El carro va en camino. Confirma su llegada antes de marcarlo como vendido.');
  if (antes.p_id) error(409, `El carro anda en una prueba de manejo con ${antes.p_seller_name}. Registra su regreso antes de marcarlo como vendido.`);
}

/** Datos de apartado y venta según el estado nuevo: se llenan al apartar o vender y se limpian en cualquier otro estado. */
function datosVenta(
  db: D1Database,
  antes: FilaCarro,
  estado: EstadoCarro,
  quien: string,
  o: { cliente?: string | null; hasta?: string | null; vendedor?: string | null; precio?: number | null } = {},
): D1PreparedStatement[] {
  const id = antes.id;
  // Si se deshace una venta, su entrega tampoco vale
  const sinEntrega = antes.status === 'vendido' ? [db.prepare('DELETE FROM deliveries WHERE car_id = ?').bind(id)] : [];
  const sinVenta = 'sold_by = NULL, sold_at = NULL, sold_price = NULL, delivered_at = NULL';
  if (estado === 'apartado') {
    return [
      ...sinEntrega,
      db.prepare(`UPDATE cars SET reserved_by = ?, reserved_for = ?, reserved_until = ?, ${sinVenta} WHERE id = ?`).bind(quien, o.cliente ?? null, o.hasta ?? null, id),
    ];
  }
  if (estado === 'vendido') {
    return [
      db
        .prepare('UPDATE cars SET sold_by = ?, sold_at = ?, sold_price = ?, reserved_for = COALESCE(?, reserved_for), reserved_until = NULL WHERE id = ?')
        .bind(o.vendedor ?? quien, ahora(), o.precio ?? precioVigente(antes), o.cliente ?? null, id),
      db.prepare('INSERT OR IGNORE INTO deliveries (car_id, updated_at) VALUES (?, ?)').bind(id, ahora()),
    ];
  }
  return [...sinEntrega, db.prepare(`UPDATE cars SET reserved_by = NULL, reserved_for = NULL, reserved_until = NULL, ${sinVenta} WHERE id = ?`).bind(id)];
}

/**
 * Apartar (para qué cliente y hasta cuándo), vender (quién lo vendió), liberar o marcar en taller.
 * Apartar y vender lo puede hacer quien tiene «Apartar y vender», sin importar su línea.
 */
carros.post('/:id/estado', async (c) => {
  const id = c.req.param('id');
  const db = c.env.DB;
  const antes = await buscarCarro(db, id);
  const b = await c.req.json<Record<string, unknown>>();
  const nuevo = estadoValido(b.status);
  const m = motivoNoEstado(c.var.user, antes, nuevo);
  if (m) error(403, m);
  const cliente = texto(b.cliente, 120);
  const hasta = fechaOpcional(b.hasta, 'Vence');
  const nota = texto(b.nota, 300);
  if (nuevo === 'apartado' && !cliente) error(400, 'Escribe para qué cliente se aparta.');
  if (nuevo === 'apartado' && hasta && hasta < hoyMexico()) error(400, 'La fecha de vencimiento del apartado ya pasó.');
  if (nuevo === antes.status && nuevo !== 'apartado') return c.json({ ok: true, sinCambios: true });
  noVenderEnMovimiento(antes, nuevo);
  if (antes.delivered_at) error(409, 'Este carro ya se entregó a su dueño. Si fue un error, deshaz la entrega primero.');
  const precioVenta = nuevo === 'vendido' ? entero(b.precio, 'El precio de venta', 1, 100_000_000) : null;

  // Quién lo vendió: el que se indique, o quien lo apartó, o quien lo marca
  let vendedor: string | null = null;
  let nombreVendedor = c.var.user.name;
  if (nuevo === 'vendido') {
    const pedido = texto(b.vendedor_id, 40) ?? antes.reserved_by ?? c.var.user.id;
    const v = await db.prepare("SELECT id, name FROM users WHERE id = ? AND status = 'activo'").bind(pedido).first<{ id: string; name: string }>();
    if (!v) error(400, 'La persona que vendió no existe o no está activa');
    vendedor = v.id;
    nombreVendedor = v.name;
  }

  const n = nota ? ` Nota: ${nota}` : '';
  const mensaje =
    nuevo === 'apartado'
      ? antes.status === 'apartado'
        ? `Cambió el apartado: ahora es para ${cliente}${hasta ? ` hasta el ${fechaCorta(hasta)}` : ''}.${n}`
        : `Lo apartó para ${cliente}${hasta ? ` hasta el ${fechaCorta(hasta)}` : ''}.${n}`
      : nuevo === 'vendido'
        ? `Lo marcó como vendido${cliente ?? antes.reserved_for ? ` a ${cliente ?? antes.reserved_for}` : ''}; lo vendió ${nombreVendedor}.${n}`
        : antes.status === 'apartado' && nuevo === 'disponible'
          ? `Liberó el apartado${antes.reserved_for ? ` de ${antes.reserved_for}` : ''}: vuelve a estar disponible.${n}`
          : antes.status === 'vendido' && nuevo === 'disponible'
            ? `Deshizo la venta${antes.reserved_for ? ` a ${antes.reserved_for}` : ''}: vuelve a estar disponible.${n}`
            : `Cambió el estado: ${NOMBRE_ESTADO[antes.status]} → ${NOMBRE_ESTADO[nuevo]}.${n}`;
  const tipo = nuevo === 'apartado' || nuevo === 'vendido' || antes.status === 'apartado' || antes.status === 'vendido' ? 'venta' : 'estado';
  await db.batch([
    db.prepare('UPDATE cars SET status = ?, updated_at = ? WHERE id = ?').bind(nuevo, ahora(), id),
    ...datosVenta(db, antes, nuevo, c.var.user.id, { cliente, hasta, vendedor, precio: precioVenta }),
    evento(db, id, c.var.user.id, tipo, mensaje),
    ...(nuevo === 'vendido' ? [db.prepare("UPDATE car_requests SET status = 'cancelada', answer = 'El auto se vendió' WHERE car_id = ? AND status IN ('pendiente', 'aceptada')").bind(id)] : []),
  ]);
  if (nuevo === 'disponible') await avisarBuscados(c, [id]);
  if (nuevo === 'vendido') {
    const jefes = await personalDe(db, antes.home_agency_id, 'ventas.reporte', { linea: antes.condition, menos: c.var.user.id });
    await avisar(c, [...jefes, vendedor === c.var.user.id ? null : vendedor], {
      kind: 'venta',
      title: `Se vendió el ${etiqueta(antes)}`,
      body: `Lo vendió ${nombreVendedor}. Falta prepararlo para entregarlo.`,
      link: `/carros/${id}`,
    });
  }
  return c.json({ ok: true });
});

carros.delete('/:id', async (c) => {
  exigir(c, 'carros.eliminar');
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  exigirLinea(c, antes.condition, 'quitar');
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const motivo = texto(b.motivo, 300);
  if (!motivo) error(400, 'Escribe por qué se quita el carro del inventario.');
  if (antes.p_id) error(409, `El carro anda en una prueba de manejo con ${antes.p_seller_name}. Registra su regreso antes de quitarlo.`);
  const t = ahora();
  const sentencias = [
    c.env.DB.prepare('UPDATE cars SET deleted_at = ?, transit_id = NULL, updated_at = ? WHERE id = ?').bind(t, t, id),
    c.env.DB.prepare("UPDATE reports SET status = 'descartado', resolved_by = ?, resolved_at = ?, resolution = 'Carro eliminado' WHERE car_id = ? AND status = 'abierto'").bind(c.var.user.id, t, id),
    evento(c.env.DB, id, c.var.user.id, 'eliminado', `Quitó el carro del inventario. Motivo: ${motivo}`),
  ];
  if (antes.t_id) {
    sentencias.push(
      c.env.DB.prepare("UPDATE movements SET status = 'cancelado', closed_by = ?, closed_at = ?, close_notes = 'Carro eliminado' WHERE id = ?").bind(
        c.var.user.id,
        t,
        antes.t_id,
      ),
    );
  }
  await c.env.DB.batch(sentencias);
  return c.json({ ok: true });
});

/** Devuelve al inventario un carro que se quitó (por error, por ejemplo). */
carros.post('/:id/restaurar', async (c) => {
  exigir(c, 'carros.eliminar');
  const id = c.req.param('id');
  const quitado = await c.env.DB.prepare('SELECT condition, vin, plates FROM cars WHERE id = ?').bind(id).first<{ condition: string; vin: string | null; plates: string | null }>();
  if (quitado) exigirLinea(c, quitado.condition, 'devolver al inventario');
  const dup = quitado && (await buscarRepetido(c.env.DB, quitado.vin, quitado.plates, id));
  if (dup) error(409, motivoRepetido(dup, quitado.vin));
  const r = await c.env.DB.prepare('UPDATE cars SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL').bind(ahora(), id).run();
  if (!r.meta.changes) error(404, 'Ese carro no está entre los quitados.');
  await evento(c.env.DB, id, c.var.user.id, 'restaurado', 'Devolvió el carro al inventario.').run();
  return c.json({ ok: true });
});

/** Registro de altas y bajas: quién dio de alta cada carro y quién lo quitó (y por qué). */
altasBajas.get('/', async (c) => {
  const u = c.var.user;
  if (!['usuarios.gestionar', 'usuarios.agencia', 'carros.eliminar'].some((p) => u.permissions.includes(p as never))) {
    error(403, 'Solo gerentes y Dirección pueden ver el registro de altas y bajas.');
  }
  const tipo = c.req.query('tipo');
  const tipos = tipo === 'alta' ? ['creado'] : tipo === 'baja' ? ['eliminado'] : ['creado', 'eliminado', 'restaurado'];
  const where = [`e.type IN (${tipos.map(() => '?').join(',')})`];
  const params: unknown[] = [...tipos];
  const agencia = c.req.query('agencia');
  if (agencia) {
    where.push('(c.home_agency_id = ? OR c.agency_id = ?)');
    params.push(agencia, agencia);
  }
  // Cada gerente, lo de sus agencias y su línea
  if (!alcanceTotal(u)) {
    where.push('c.home_agency_id IN (SELECT value FROM json_each(?))');
    params.push(JSON.stringify(u.agencias));
    if (u.area) (where.push('c.condition = ?'), params.push(u.area));
  }
  const persona = c.req.query('persona');
  if (persona) {
    where.push('e.user_id = ?');
    params.push(persona);
  }
  const dias = Number(c.req.query('dias') ?? 0);
  if (dias > 0) {
    where.push('e.created_at >= ?');
    params.push(new Date(Date.now() - dias * 86_400_000).toISOString());
  }
  const { results } = await c.env.DB.prepare(
    `SELECT e.id, e.type, e.message, e.created_at, e.car_id, u.name AS user_name, u.role AS user_role,
            c.brand, c.model, c.year, c.version, c.color, c.plates, c.vin, c.stock_number, c.condition, c.status,
            (c.deleted_at IS NOT NULL) AS quitado, COALESCE(ha.name, a.name) AS agency_name
       FROM car_events e
       JOIN cars c ON c.id = e.car_id
       LEFT JOIN users u ON u.id = e.user_id
       LEFT JOIN agencies a ON a.id = c.agency_id
       LEFT JOIN agencies ha ON ha.id = c.home_agency_id
      WHERE ${where.join(' AND ')}
      ORDER BY e.created_at DESC LIMIT 500`,
  )
    .bind(...params)
    .all<Record<string, unknown>>();
  return c.json(results.map((r) => ({ ...r, quitado: !!r.quitado })));
});

// ---------------------------------------------------------------------------
// Traslados entre agencias

carros.post('/:id/salida', async (c) => {
  exigir(c, 'carros.mover');
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  if (carro.t_id) {
    error(
      409,
      `Este carro ya va en camino a ${carro.t_to_agency_name}: lo lleva ${carro.t_driver_name ?? 'alguien'} (lo registró ${carro.t_started_by_name ?? 'otra persona'} ${haceTexto(carro.t_started_at)}).`,
    );
  }

  if (carro.p_id) {
    error(409, `Este carro anda en una prueba de manejo con ${carro.p_seller_name} desde ${haceTexto(carro.p_out_at)}. Registra su regreso antes de mandarlo a otro lugar.`);
  }
  if (carro.delivered_at) error(409, 'Este carro ya se entregó a su dueño.');

  const b = await c.req.json<Record<string, unknown>>();
  // Lo que la persona vio en su pantalla. Si cambió mientras llenaba el formulario, no adivinamos.
  const vio = texto(b.desde, 40);
  if (vio && vio !== carro.agency_id) {
    error(409, `La ubicación cambió mientras registrabas: ahora la app dice que está en ${carro.agency_name ?? 'otra agencia'}. Revisa antes de continuar.`);
  }

  // Registrada sin señal: si mientras tanto el carro se movió (aunque haya vuelto al mismo lugar), no se guarda encima
  const cuando = momentoRegistrado(b.cuando);
  if (cuando) {
    const despues = await c.env.DB.prepare(
      `SELECT a.name AS destino, m.closed_at FROM movements m LEFT JOIN agencies a ON a.id = m.to_agency_id
       WHERE m.car_id = ? AND (m.started_at > ? OR m.closed_at > ?) ORDER BY m.started_at DESC LIMIT 1`,
    )
      .bind(id, cuando, cuando)
      .first<{ destino: string | null; closed_at: string | null }>();
    if (despues) {
      error(
        409,
        `Mientras no había señal, alguien más registró un traslado de este carro${despues.destino ? ` hacia ${despues.destino}` : ''}. Revisa dónde está antes de registrar la salida otra vez.`,
      );
    }
  }

  const destino = texto(b.to_agency_id, 40);
  if (!destino) error(400, 'Elige a qué agencia va el carro');
  if (destino === carro.agency_id) error(400, 'El carro ya está en esa agencia');
  const nombreDestino = await nombreAgencia(c.env.DB, destino);

  let driverId = texto(b.driver_id, 40);
  const driverName = driverId ? null : texto(b.driver_name, 120);
  if (!driverId && !driverName) driverId = c.var.user.id;
  let nombreChofer = driverName;
  if (driverId) {
    const d = await c.env.DB.prepare("SELECT name FROM users WHERE id = ? AND status = 'activo'").bind(driverId).first<{ name: string }>();
    if (!d) error(400, 'La persona elegida no existe o no está activa');
    nombreChofer = d.name;
    const ocupado = await trasladoDeChofer(c.env.DB, driverId);
    if (ocupado) {
      error(
        409,
        `${d.name} ya aparece llevando el ${etiqueta(ocupado)}${ocupado.plates ? ` (${ocupado.plates})` : ''} hacia ${ocupado.destino}, registrado por ${ocupado.registro ?? 'otra persona'} ${haceTexto(ocupado.started_at)}. Una persona no puede llevar dos carros a la vez: primero confirmen esa llegada o cancelen ese traslado.`,
      );
    }
  }

  const notas = texto(b.notes, 500);
  const medida = medidas(b);
  const lugarDestino = await c.env.DB.prepare('SELECT kind, brand FROM agencies WHERE id = ?').bind(destino).first<{ kind: string; brand: string | null }>();
  const destinoTipo = lugarDestino?.kind;
  const traspaso = b.traspaso === true && (destinoTipo === 'agencia' || destinoTipo === 'bodega') && destino !== carro.home_agency_id ? 1 : 0;
  if (traspaso) {
    const m = motivoNoMarca(carro, { name: nombreDestino, brand: lugarDestino?.brand });
    if (m) error(400, m);
  }
  const nuevoEstado = b.estado === undefined || b.estado === null || b.estado === '' ? null : estadoValido(b.estado);
  if (nuevoEstado && nuevoEstado !== carro.status && !c.var.user.permissions.includes('carros.editar') && nuevoEstado !== 'taller' && nuevoEstado !== 'disponible') {
    error(403, 'No tienes permiso para cambiar el estado del carro.');
  }
  const movId = nuevoId();
  const t = ahora();
  const inicio = cuando ?? t;
  const desde = carro.agency_name ? `de ${carro.agency_name} ` : '';
  const cambioEstado =
    nuevoEstado && nuevoEstado !== carro.status
      ? [
          c.env.DB.prepare('UPDATE cars SET status = ? WHERE id = ?').bind(nuevoEstado, id),
          evento(c.env.DB, id, c.var.user.id, 'estado', `Cambió el estado: ${NOMBRE_ESTADO[carro.status]} → ${NOMBRE_ESTADO[nuevoEstado]}.`),
        ]
      : [];
  await lote(
    c.env.DB,
    [
      c.env.DB.prepare(
        `INSERT INTO movements (id, car_id, from_agency_id, to_agency_id, driver_id, driver_name, status, notes, started_by, started_at, transfer, out_km, out_fuel)
         VALUES (?, ?, ?, ?, ?, ?, 'transito', ?, ?, ?, ?, ?, ?)`,
      ).bind(movId, id, carro.agency_id, destino, driverId, driverName, notas, c.var.user.id, inicio, traspaso, medida.km, medida.gas),
      // Si otra agencia lo había pedido, ya se le mandó
      c.env.DB.prepare("UPDATE car_requests SET status = 'enviada' WHERE car_id = ? AND to_agency_id = ? AND status IN ('pendiente', 'aceptada')").bind(id, destino),
      // Las llaves se van con quien lo lleva
      c.env.DB.prepare('UPDATE cars SET transit_id = ?, updated_at = ?, key_holder_id = ?, key_place = ?, key_at = ? WHERE id = ?').bind(movId, t, driverId, driverName, inicio, id),
      evento(
        c.env.DB,
        id,
        c.var.user.id,
        'salida',
        `Registró la salida ${desde}hacia ${nombreDestino}${traspaso ? ' como traspaso (al llegar será de esa agencia)' : ''}. Lo lleva ${nombreChofer}.${medida.texto && ` Salió con ${medida.texto}.`}${notas ? ` Nota: ${notas}` : ''}${notaSinSenal(cuando)}`,
      ),
      ...cambioEstado,
    ],
    async (tipo) => {
      if (tipo === 'chofer') error(409, `${nombreChofer} ya aparece llevando otro carro en este momento. Una persona no puede llevar dos carros a la vez.`);
      const ahoraCarro = await buscarCarro(c.env.DB, id);
      error(
        409,
        `Alguien se adelantó: ${ahoraCarro.t_started_by_name ?? 'otra persona'} acaba de registrar la salida de este carro hacia ${ahoraCarro.t_to_agency_name ?? 'otra agencia'} (lo lleva ${ahoraCarro.t_driver_name ?? 'alguien'}).`,
      );
    },
  );
  const reciben = await personalDe(c.env.DB, destino, 'carros.mover', { menos: c.var.user.id });
  await avisar(c, reciben.filter((x) => x !== driverId), {
    kind: 'salida',
    title: `Va para ${nombreDestino} el ${etiqueta(carro)}`,
    body: `Salió${carro.agency_name ? ` de ${carro.agency_name}` : ''} y lo lleva ${nombreChofer}. Confirma cuando llegue.`,
    link: `/carros/${id}`,
  });
  return c.json({ ok: true, movimiento: movId });
});

/** Kilometraje y gasolina que se anotan al salir o al llegar (los dos son opcionales). */
function medidas(b: Record<string, unknown>) {
  const km = entero(b.km, 'El kilometraje', 0, 3_000_000);
  const gas = entero(b.fuel, 'La gasolina', 0, 4);
  return { km, gas, texto: [km !== null && `${fmtNumero(km)} km`, gas !== null && (gas === 0 ? 'tanque vacío' : gas === 4 ? 'tanque lleno' : `${TANQUE[gas]} de tanque`)].filter(Boolean).join(' y ') };
}

/** Valida que el traslado que la persona vio sigue abierto. */
async function trasladoVigente(c: { env: { DB: D1Database } }, carro: FilaCarro, vio: string | null) {
  if (vio && vio !== carro.t_id) await explicarCierre(c.env.DB, vio);
  if (!carro.t_id) error(409, 'Este carro ya no va en tránsito. Ya está actualizado.');
  return {
    to_agency_id: carro.t_to_agency_id,
    to_agency_name: carro.t_to_agency_name,
    to_agency_kind: carro.t_to_agency_kind,
    driver_id: carro.t_driver_id,
    started_by_id: carro.t_started_by_id,
  };
}

carros.post('/:id/llegada', async (c) => {
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const t = await trasladoVigente(c, carro, texto(b.movimiento, 40));
  const motivo = motivoNoConfirmar(c.var.user, t);
  if (motivo) error(403, motivo);

  const notas = texto(b.notes, 500);
  const medida = medidas(b);
  const momento = ahora();
  // Confirmada sin señal: cuenta la hora en que se recibió (nunca antes de que saliera)
  const cuando = momentoRegistrado(b.cuando);
  const salio = medida.km === null ? null : ((await c.env.DB.prepare('SELECT out_km FROM movements WHERE id = ?').bind(carro.t_id).first<{ out_km: number | null }>())?.out_km ?? null);
  // Lo enviado sin señal no se rechaza por esto: la llegada importa más que el kilometraje
  if (salio !== null && medida.km! < salio && !cuando) error(400, `Salió con ${fmtNumero(salio)} km: no pudo llegar con menos. Revisa el tablero.`);
  const recorrido = salio !== null && medida.km! >= salio ? ` (recorrió ${fmtNumero(medida.km! - salio)} km)` : '';
  const recibido = cuando && carro.t_started_at && cuando > carro.t_started_at ? cuando : momento;
  const externo = carro.t_to_agency_kind === 'taller' || carro.t_to_agency_kind === 'otro';
  await lote(
    c.env.DB,
    [
      c.env.DB.prepare(
        "UPDATE movements SET status = 'entregado', closed_by = ?, closed_at = ?, close_notes = ?, in_km = ?, in_fuel = ? WHERE id = ?",
      ).bind(c.var.user.id, recibido, notas, medida.km, medida.gas, carro.t_id),
      ...(medida.km === null ? [] : [c.env.DB.prepare('UPDATE cars SET mileage = ?1 WHERE id = ?2 AND COALESCE(mileage, 0) < ?1').bind(medida.km, id)]),
      c.env.DB.prepare(
        // Las llaves quedan con quien lo recibió; en un taller externo, en el taller. El cajón era del patio anterior.
        `UPDATE cars SET agency_id = ?, transit_id = NULL, updated_at = ?, seen_at = ?, seen_by = ?, seen_agency_id = ?,
                spot = NULL, key_holder_id = ?, key_place = ?, key_at = ? WHERE id = ? AND transit_id = ?`,
      ).bind(
        carro.t_to_agency_id, momento, momento, c.var.user.id, carro.t_to_agency_id,
        externo ? null : c.var.user.id, externo ? carro.t_to_agency_name : null, recibido, id, carro.t_id,
      ),
      evento(
        c.env.DB,
        id,
        c.var.user.id,
        'llegada',
        `Confirmó que llegó a ${carro.t_to_agency_name}. Lo trajo ${carro.t_driver_name ?? 'alguien'}.${medida.texto && ` Llegó con ${medida.texto}${recorrido}.`}${notas ? ` Nota: ${notas}` : ''}${notaSinSenal(cuando)}`,
      ),
      ...(carro.t_transfer
        ? [
            c.env.DB.prepare('UPDATE cars SET home_agency_id = ? WHERE id = ?').bind(carro.t_to_agency_id, id),
            evento(c.env.DB, id, c.var.user.id, 'traspaso', `Traspaso: ahora es de ${carro.t_to_agency_name} (antes de ${carro.home_agency_name ?? '—'}).`),
          ]
        : []),
    ],
    () => explicarCierre(c.env.DB, carro.t_id!),
  );
  await avisar(c, [carro.t_started_by_id, carro.t_driver_id].filter((x) => x !== c.var.user.id), {
    kind: 'llegada',
    title: `Llegó a ${carro.t_to_agency_name} el ${etiqueta(carro)}`,
    body: `Lo recibió ${c.var.user.name}.`,
    link: `/carros/${id}`,
  });
  return c.json({ ok: true });
});

carros.post('/:id/cancelar-salida', async (c) => {
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const t = await trasladoVigente(c, carro, texto(b.movimiento, 40));
  const motivo = motivoNoCancelar(c.var.user, t);
  if (motivo) error(403, motivo);

  const momento = ahora();
  await lote(
    c.env.DB,
    [
      c.env.DB.prepare("UPDATE movements SET status = 'cancelado', closed_by = ?, closed_at = ?, close_notes = ? WHERE id = ?").bind(
        c.var.user.id,
        momento,
        texto(b.notes, 500),
        carro.t_id,
      ),
      c.env.DB.prepare('UPDATE cars SET transit_id = NULL, updated_at = ? WHERE id = ? AND transit_id = ?').bind(momento, id, carro.t_id),
      evento(
        c.env.DB,
        id,
        c.var.user.id,
        'cancelado',
        `Canceló el traslado a ${carro.t_to_agency_name}. El carro sigue en ${carro.agency_name ?? 'su agencia'}.`,
      ),
    ],
    () => explicarCierre(c.env.DB, carro.t_id!),
  );
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Reportes de ubicación: "lo vi en otro lugar" / "no está donde dice la app"

carros.post('/:id/reportes', async (c) => {
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  const b = await c.req.json<Record<string, unknown>>();
  const agencia = texto(b.agency_id, 40);
  const notas = texto(b.notes, 500);
  let nombre: string | null = null;
  if (agencia) {
    nombre = await nombreAgencia(c.env.DB, agencia);
    if (!carro.t_id && agencia === carro.agency_id) error(400, `La app ya dice que está en ${nombre}.`);
  } else if (!notas) {
    error(400, 'Cuéntanos qué pasa: elige dónde lo viste o escribe una nota.');
  }

  const t = ahora();
  const u = c.var.user.id;
  const mensaje = agencia
    ? `Avisó que lo vio en ${nombre}, aunque la app decía ${carro.t_id ? `que iba a ${carro.t_to_agency_name}` : (carro.agency_name ?? 'otra cosa')}.`
    : `Avisó que no lo encuentra en ${carro.t_id ? 'el traslado registrado' : (carro.agency_name ?? 'su agencia')}.`;
  // Si la misma persona ya tenía un aviso abierto de este carro, se actualiza en lugar de duplicarse.
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE reports SET status = 'descartado', resolved_by = ?, resolved_at = ?, resolution = 'Reemplazado por un aviso más reciente'
        WHERE car_id = ? AND created_by = ? AND status = 'abierto'`,
    ).bind(u, t, id, u),
    c.env.DB.prepare(
      'INSERT INTO reports (id, car_id, agency_id, notes, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(nuevoId(), id, agencia, notas, 'abierto', u, t),
    evento(c.env.DB, id, u, 'reporte', `${mensaje}${notas ? ` Nota: ${notas}` : ''}`),
  ]);
  const resuelven = [
    ...(await personalDe(c.env.DB, carro.agency_id, 'reportes.resolver', { menos: u })),
    ...(await personalDe(c.env.DB, agencia, 'reportes.resolver', { menos: u })),
  ];
  await avisar(c, resuelven, {
    kind: 'aviso',
    title: `Ubicación en duda: ${etiqueta(carro)}`,
    body: `${c.var.user.name} ${mensaje.charAt(0).toLowerCase()}${mensaje.slice(1)}`,
    link: `/carros/${id}`,
  });
  return c.json({ ok: true }, 201);
});

reportes.put('/:rid', async (c) => {
  exigir(c, 'reportes.resolver');
  const rid = c.req.param('rid');
  const b = await c.req.json<Record<string, unknown>>();
  const accion = String(b.accion ?? '');
  if (accion !== 'confirmar' && accion !== 'descartar') error(400, 'Acción inválida');
  const r = await c.env.DB.prepare(
    `SELECT r.id, r.car_id, r.agency_id, r.status, a.name AS agency_name, u.name AS autor
       FROM reports r LEFT JOIN agencies a ON a.id = r.agency_id LEFT JOIN users u ON u.id = r.created_by
      WHERE r.id = ?`,
  )
    .bind(rid)
    .first<{ id: string; car_id: string; agency_id: string | null; status: string; agency_name: string | null; autor: string | null }>();
  if (!r) error(404, 'No existe ese aviso');
  if (r.status !== 'abierto') error(409, 'Ese aviso ya fue resuelto por alguien más.');
  const carro = await buscarCarro(c.env.DB, r.car_id);
  const u = c.var.user.id;
  const t = ahora();
  const notas = texto(b.notes, 500);

  if (accion === 'descartar') {
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE reports SET status = 'descartado', resolved_by = ?, resolved_at = ?, resolution = ? WHERE id = ? AND status = 'abierto'",
      ).bind(u, t, notas, rid),
      evento(c.env.DB, r.car_id, u, 'reporte', `Cerró el aviso de ${r.autor ?? 'alguien'}: la ubicación de la app es correcta.${notas ? ` Nota: ${notas}` : ''}`),
    ]);
    return c.json({ ok: true });
  }

  if (!r.agency_id) error(400, 'Este aviso no dice dónde está el carro. Corrige la ubicación editando el carro y luego ciérralo.');
  const sentencias: D1PreparedStatement[] = [];
  if (carro.t_id && carro.t_transfer && carro.t_to_agency_id === r.agency_id) {
    sentencias.push(c.env.DB.prepare('UPDATE cars SET home_agency_id = ? WHERE id = ?').bind(r.agency_id, r.car_id));
  }
  if (carro.t_id) {
    const llego = carro.t_to_agency_id === r.agency_id;
    sentencias.push(
      c.env.DB.prepare('UPDATE movements SET status = ?, closed_by = ?, closed_at = ?, close_notes = ? WHERE id = ?').bind(
        llego ? 'entregado' : 'cancelado',
        u,
        t,
        `Cerrado con el aviso de ${r.autor ?? 'alguien'}`,
        carro.t_id,
      ),
    );
  }
  sentencias.push(
    c.env.DB.prepare('UPDATE cars SET agency_id = ?, transit_id = NULL, spot = NULL, updated_at = ? WHERE id = ?').bind(r.agency_id, t, r.car_id),
    c.env.DB.prepare(
      `UPDATE reports SET status = CASE WHEN agency_id = ? THEN 'confirmado' ELSE 'descartado' END,
              resolved_by = ?, resolved_at = ?, resolution = ?
        WHERE car_id = ? AND status = 'abierto'`,
    ).bind(r.agency_id, u, t, notas ?? `Se confirmó que está en ${r.agency_name}`, r.car_id),
    evento(
      c.env.DB,
      r.car_id,
      u,
      'ubicacion',
      `Confirmó el aviso de ${r.autor ?? 'alguien'}: el carro está en ${r.agency_name}${
        carro.t_id ? ` (se cerró el traslado a ${carro.t_to_agency_name})` : carro.agency_name ? ` (la app decía ${carro.agency_name})` : ''
      }.${notas ? ` Nota: ${notas}` : ''}`,
    ),
  );
  await lote(c.env.DB, sentencias, () => error(409, 'El carro cambió mientras resolvías el aviso. Revisa y vuelve a intentar.'));
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Bitácora de movimientos: quién, de dónde, a dónde, quién lo llevó, quién lo recibió

movimientos.get('/', async (c) => {
  const estado = c.req.query('estado');
  const agencia = c.req.query('agencia');
  const persona = c.req.query('persona');
  const dias = Number(c.req.query('dias') ?? 0);
  const q = c.req.query('q') ?? '';

  const where = ['c.deleted_at IS NULL'];
  const params: unknown[] = [];
  if (estado && ['transito', 'entregado', 'cancelado'].includes(estado)) {
    where.push('m.status = ?');
    params.push(estado);
  }
  if (agencia) {
    where.push('(m.from_agency_id = ? OR m.to_agency_id = ?)');
    params.push(agencia, agencia);
  }
  if (persona) {
    where.push('(m.driver_id = ? OR m.started_by = ? OR m.closed_by = ?)');
    params.push(persona, persona, persona);
  }
  if (dias > 0) {
    where.push('m.started_at >= ?');
    params.push(new Date(Date.now() - dias * 86_400_000).toISOString());
  }
  for (const t of normalizar(q).split(' ').map((x) => x.replace(/[-.]/g, '')).filter(Boolean).slice(0, 6)) {
    where.push("c.search_text LIKE ? ESCAPE '\\'");
    params.push(`%${t.replace(/[\\%_]/g, (m) => '\\' + m)}%`);
  }

  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.car_id, c.brand, c.model, c.year, c.plates AS car_plates, c.stock_number AS car_stock, c.color AS car_color,
            m.status, fa.name AS from_agency_name, ta.name AS to_agency_name,
            m.from_agency_id, fa.kind AS from_agency_kind, m.to_agency_id, ta.kind AS to_agency_kind,
            COALESCE(du.name, m.driver_name) AS driver_name, su.name AS started_by_name, m.started_at,
            m.driver_id, m.started_by AS started_by_id, m.closed_by AS closed_by_id,
            cu.name AS closed_by_name, m.closed_at, m.notes, m.close_notes, m.transfer
       FROM movements m
       JOIN cars c ON c.id = m.car_id
       LEFT JOIN agencies fa ON fa.id = m.from_agency_id
       LEFT JOIN agencies ta ON ta.id = m.to_agency_id
       LEFT JOIN users du ON du.id = m.driver_id
       LEFT JOIN users su ON su.id = m.started_by
       LEFT JOIN users cu ON cu.id = m.closed_by
      WHERE ${where.join(' AND ')}
      ORDER BY m.started_at DESC LIMIT 300`,
  )
    .bind(...params)
    .all<Record<string, unknown> & { brand: string; model: string; year: number | null }>();
  return c.json(
    results.map(({ brand, model, year, ...m }) => ({ ...m, car_label: etiqueta({ brand, model, year }) })),
  );
});

/** Poner o cambiar el precio: asesores (autos de sus agencias), valuadores y gerentes. Queda quién, cuándo, de cuánto a cuánto y por qué. */
carros.put('/:id/precio', async (c) => {
  const u = c.var.user;
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  const m = motivoNoPrecio(u, antes);
  if (m) error(403, m);
  const b = await c.req.json<Record<string, unknown>>();
  const precio = entero(b.price, 'El precio', 1, 100_000_000);
  if (precio === null) error(400, 'Escribe el precio');
  if (b.antes !== undefined && b.antes !== antes.price) error(409, `Alguien ya cambió el precio a ${fmtPrecio(antes.price)}. Revísalo antes de guardar.`);
  if (precio === antes.price) error(400, 'Ese ya es su precio');
  if (precioVigente(antes) !== antes.price && antes.sale_price !== null && precio <= antes.sale_price) error(400, `Tiene una oferta de ${fmtPrecio(antes.sale_price)}. El precio normal debe ser mayor: cambia primero la oferta.`);
  const razon = texto(b.reason, 200);
  const [r] = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE cars SET price = ?, updated_at = ? WHERE id = ? AND price IS ? AND status != 'vendido'").bind(precio, ahora(), id, antes.price),
    c.env.DB
      .prepare("INSERT INTO car_events (id, car_id, user_id, type, message, created_at) SELECT ?, ?, ?, 'precio', ?, ? WHERE changes() > 0")
      .bind(nuevoId(), id, u.id, `${antes.price === null ? `Le puso precio: ${fmtPrecio(precio)}` : `Cambió el precio: ${fmtPrecio(antes.price)} → ${fmtPrecio(precio)}`}.${razon ? ` ${razon}` : ''}`, ahora()),
  ]);
  if (!r.meta.changes) error(409, 'Alguien cambió este auto mientras guardabas. Revísalo e intenta de nuevo.');
  // Si lo movió alguien que no es gerente, su gerente se entera
  if (!administraPersonal(u)) {
    const jefes = await personalDe(c.env.DB, antes.home_agency_id, 'catalogo.gestionar', { linea: antes.condition, menos: u.id });
    await avisar(c, jefes, { kind: 'precio', title: `${u.name} ${antes.price === null ? 'le puso precio al' : 'cambió el precio del'} ${etiqueta(antes)}`, body: `${antes.price === null ? '' : `${fmtPrecio(antes.price)} → `}${fmtPrecio(precio)}${razon ? `. ${razon}` : ''}`, link: `/carros/${id}` });
  }
  return c.json({ ok: true });
});

/** Foto de las placas de un auto que ya está en el inventario. */
carros.post('/:id/foto-placas', async (c) => {
  const u = c.var.user;
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  exigirFotos(u, carro);
  const mime = (c.req.header('Content-Type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(mime)) error(415, 'Formato de imagen no soportado');
  const datos = await c.req.arrayBuffer();
  if (!datos.byteLength) error(400, 'La foto está vacía');
  if (datos.byteLength > MAX_FOTO) error(413, 'La foto es demasiado grande');
  const f = await guardarFotoPlacas(c.env, id, datos, mime, u.id);
  await c.env.DB.batch([...f.sentencias, evento(c.env.DB, id, u.id, 'editado', carro.plates_photo_id ? 'Cambió la foto de las placas.' : 'Subió la foto de las placas.')]);
  if (carro.plates_photo_id) await c.env.FOTOS?.delete(claveR2(carro.plates_photo_id)).catch(() => {});
  return c.json({ id: f.id }, 201);
});

// ---------------------------------------------------------------------------
// Ficha del QR (lo que ve quien escanea el auto): mostrarla u ocultarla, precio de oferta, promoción y descripción

carros.put('/:id/ficha', async (c) => {
  exigir(c, 'catalogo.gestionar');
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  exigirLinea(c, antes.condition, 'cambiar la ficha del QR de');
  const b = await c.req.json<Record<string, unknown>>();
  const published = b.published === undefined ? antes.published : b.published === true || b.published === 1 ? 1 : 0;
  const salePrice = b.sale_price === undefined ? antes.sale_price : entero(b.sale_price, 'El precio de oferta', 0, 100_000_000);
  if (salePrice !== null && antes.price !== null && salePrice >= antes.price) {
    error(400, `El precio de oferta debe ser menor al precio normal (${fmtPrecio(antes.price)}).`);
  }
  const promoText = b.promo_text === undefined ? antes.promo_text : texto(b.promo_text, 120);
  const promoUntil = b.promo_until === undefined ? antes.promo_until : fechaOpcional(b.promo_until, 'Vigencia');
  const desc = b.public_description === undefined ? antes.public_description : texto(b.public_description, 2000);

  const cambios: string[] = [];
  if (published !== antes.published) cambios.push(published ? 'se muestra al escanear' : 'no se muestra al escanear');
  if (salePrice !== antes.sale_price) {
    cambios.push(salePrice === null ? 'quitó el precio de oferta' : `puso precio de oferta ${fmtPrecio(salePrice)} (normal ${fmtPrecio(antes.price)})`);
  }
  if (promoText !== antes.promo_text) cambios.push(promoText ? `promoción «${promoText}»` : 'quitó la promoción');
  if (promoUntil !== antes.promo_until) cambios.push(promoUntil ? `vigente hasta el ${promoUntil}` : 'sin fecha de vencimiento');
  if (desc !== antes.public_description) cambios.push('descripción');
  if (!cambios.length) return c.json({ ok: true, sinCambios: true });

  await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE cars SET published = ?, sale_price = ?, promo_text = ?, promo_until = ?, public_description = ?, updated_at = ? WHERE id = ?',
    ).bind(published, salePrice, promoText, promoUntil, desc, ahora(), id),
    evento(c.env.DB, id, c.var.user.id, 'catalogo', `Ficha del QR: ${cambios.join(', ')}.`),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Fotos

carros.post('/:id/fotos', async (c) => {
  const u = c.var.user;
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  exigirFotos(u, carro);
  const mime = (c.req.header('Content-Type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(mime)) error(415, 'Formato de imagen no soportado');
  const datos = await c.req.arrayBuffer();
  if (!datos.byteLength) error(400, 'La foto está vacía');
  if (datos.byteLength > MAX_FOTO) error(413, 'La foto es demasiado grande');

  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE car_id = ?').bind(id).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_FOTOS_POR_CARRO) error(409, `Máximo ${MAX_FOTOS_POR_CARRO} fotos por carro`);

  const fotoId = nuevoId(24);
  const t = ahora();
  // Con R2 la foto va como archivo y la base solo guarda el registro; sin R2, la foto va dentro de la base
  const enR2 = !!c.env.FOTOS;
  if (c.env.FOTOS) await c.env.FOTOS.put(claveR2(fotoId), datos, { httpMetadata: { contentType: mime } });
  const sentencias = [
    c.env.DB.prepare('INSERT INTO photos (id, car_id, mime, data, size, created_by, created_at, r2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(
      fotoId,
      id,
      mime,
      enR2 ? new ArrayBuffer(0) : datos,
      datos.byteLength,
      u.id,
      t,
      enR2 ? 1 : 0,
    ),
    c.env.DB.prepare('UPDATE cars SET updated_at = ? WHERE id = ?').bind(t, id),
  ];
  if (!carro.cover_photo_id) {
    sentencias.push(c.env.DB.prepare('UPDATE cars SET cover_photo_id = ? WHERE id = ?').bind(fotoId, id));
  }
  try {
    await c.env.DB.batch(sentencias);
  } catch (e) {
    // Si no quedó el registro, no se deja el archivo suelto
    if (enR2) await c.env.FOTOS?.delete(claveR2(fotoId)).catch(() => {});
    throw e;
  }
  return c.json({ id: fotoId }, 201);
});

/** La misma foto en chico, para las listas. La hace el celular al subirla. */
carros.post('/:id/fotos/:foto/chica', async (c) => {
  const id = c.req.param('id');
  exigirFotos(c.var.user, await buscarCarro(c.env.DB, id));
  if ((c.req.header('Content-Type') ?? '').split(';')[0].trim() !== 'image/jpeg') error(415, 'Formato de imagen no soportado');
  const datos = await c.req.arrayBuffer();
  if (!datos.byteLength || datos.byteLength > 90_000) error(413, 'La foto chica pesa demasiado');
  const foto = c.req.param('foto');
  const f = await c.env.DB.prepare('SELECT r2 FROM photos WHERE id = ? AND car_id = ? AND only_mini = 0').bind(foto, id).first<{ r2: number }>();
  if (!f) error(404, 'Foto no encontrada');
  if (f.r2) await c.env.FOTOS?.put(claveMini(foto), datos, { httpMetadata: { contentType: 'image/jpeg' } });
  await c.env.DB.prepare('UPDATE photos SET mini = ?, mini_size = ? WHERE id = ?').bind(f.r2 ? null : datos, datos.byteLength, foto).run();
  return c.json({ ok: true }, 201);
});

/** «No borrar»: sus fotos se quedan aunque cumplan el plazo. */
carros.put('/:id/no-borrar', async (c) => {
  const id = c.req.param('id');
  if (!administraPersonal(c.var.user)) error(403, 'Esto lo marca un gerente.');
  await buscarCarro(c.env.DB, id);
  const si = !!(await c.req.json<{ si?: unknown }>()).si;
  const r = await c.env.DB.prepare('UPDATE cars SET keep_files = ? WHERE id = ? AND keep_files != ?').bind(si ? 1 : 0, id, si ? 1 : 0).run();
  if (r.meta.changes) await evento(c.env.DB, id, c.var.user.id, 'editado', si ? 'Marcó «No borrar» sus fotos.' : 'Sus fotos ya se pueden borrar cuando cumplan el plazo.').run();
  return c.json({ ok: true });
});

carros.put('/:id/portada', async (c) => {
  exigir(c, 'carros.editar');
  const id = c.req.param('id');
  exigirLinea(c, (await buscarCarro(c.env.DB, id)).condition, 'cambiar fotos de');
  const { foto } = await c.req.json<{ foto: string }>();
  const r = await c.env.DB.prepare(
    'UPDATE cars SET cover_photo_id = ?, updated_at = ? WHERE id = ? AND EXISTS (SELECT 1 FROM photos WHERE id = ? AND car_id = ?)',
  )
    .bind(foto, ahora(), id, foto, id)
    .run();
  if (!r.meta.changes) error(404, 'Foto no encontrada');
  return c.json({ ok: true });
});

carros.delete('/:id/fotos/:foto', async (c) => {
  exigir(c, 'carros.editar');
  const id = c.req.param('id');
  const foto = c.req.param('foto');
  exigirLinea(c, (await buscarCarro(c.env.DB, id)).condition, 'cambiar fotos de');
  const fila = await c.env.DB.prepare('SELECT r2 FROM photos WHERE id = ? AND car_id = ?').bind(foto, id).first<{ r2: number }>();
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM photos WHERE id = ? AND car_id = ?').bind(foto, id),
    c.env.DB.prepare(
      `UPDATE cars SET cover_photo_id = (SELECT id FROM photos WHERE car_id = ? ORDER BY created_at LIMIT 1), updated_at = ?
        WHERE id = ? AND cover_photo_id = ?`,
    ).bind(id, ahora(), id, foto),
  ]);
  if (fila?.r2) await borrarArchivos(c.env, [foto]).catch(() => {});
  return c.json({ ok: true });
});
