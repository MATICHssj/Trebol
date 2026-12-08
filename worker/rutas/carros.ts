import { Hono } from 'hono';
import { ESTADOS_CARRO, type Carro, type EstadoCarro } from '../../shared/tipos';
import { normalizar } from '../../shared/texto';
import { exigir, requiereSesion } from '../auth';
import type { App } from '../tipos';
import { ahora, entero, error, fmtNumero, fmtPrecio, nuevoId, texto } from '../util';

export const carros = new Hono<App>();
export const fotosPublicas = new Hono<App>();

const MAX_FOTO = 1_800_000; // bytes; D1 permite valores de hasta ~2 MB
const MAX_FOTOS_POR_CARRO = 12;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

// ---------------------------------------------------------------------------
// Consultas

export const SELECT_CARRO = `
  SELECT c.id, c.stock_number, c.vin, c.plates, c.brand, c.model, c.version, c.year, c.color,
         c.mileage, c.transmission, c.price, c.status, c.notes, c.agency_id, a.name AS agency_name,
         c.cover_photo_id, c.created_at, c.updated_at, c.created_by,
         m.id AS t_id, m.to_agency_id AS t_to_agency_id, ta.name AS t_to_agency_name,
         fa.name AS t_from_agency_name, m.driver_id AS t_driver_id,
         COALESCE(du.name, m.driver_name) AS t_driver_name, m.started_at AS t_started_at,
         su.name AS t_started_by_name, m.notes AS t_notes
    FROM cars c
    LEFT JOIN agencies a  ON a.id = c.agency_id
    LEFT JOIN movements m ON m.id = c.transit_id
    LEFT JOIN agencies ta ON ta.id = m.to_agency_id
    LEFT JOIN agencies fa ON fa.id = m.from_agency_id
    LEFT JOIN users du    ON du.id = m.driver_id
    LEFT JOIN users su    ON su.id = m.started_by`;

type FilaCarro = Omit<Carro, 'transito'> & {
  created_by: string | null;
  t_id: string | null;
  t_to_agency_id: string;
  t_to_agency_name: string;
  t_from_agency_name: string | null;
  t_driver_id: string | null;
  t_driver_name: string | null;
  t_started_at: string;
  t_started_by_name: string | null;
  t_notes: string | null;
};

export function aCarro(f: FilaCarro): Carro {
  const {
    t_id,
    t_to_agency_id,
    t_to_agency_name,
    t_from_agency_name,
    t_driver_id,
    t_driver_name,
    t_started_at,
    t_started_by_name,
    t_notes,
    created_by: _cb,
    ...resto
  } = f;
  return {
    ...resto,
    transito: t_id
      ? {
          id: t_id,
          to_agency_id: t_to_agency_id,
          to_agency_name: t_to_agency_name,
          from_agency_name: t_from_agency_name,
          driver_id: t_driver_id,
          driver_name: t_driver_name,
          started_at: t_started_at,
          started_by_name: t_started_by_name,
          notes: t_notes,
        }
      : null,
  };
}

export function etiqueta(c: { brand: string; model: string; year: number | null }): string {
  return [c.brand, c.model, c.year ?? ''].join(' ').trim();
}

function textoBusqueda(c: Record<string, unknown>): string {
  const partes = [
    c.brand,
    c.model,
    c.version,
    c.year,
    c.color,
    c.plates,
    c.vin,
    c.stock_number,
    c.transmission,
    c.notes,
  ]
    .filter((x) => x !== null && x !== undefined && x !== '')
    .join(' ');
  const n = normalizar(partes);
  // Variante sin guiones ni puntos para que "ABC-123" y "abc123" coincidan
  return `${n} ${n.replace(/[-.]/g, '')}`;
}

async function buscarCarro(db: D1Database, id: string): Promise<FilaCarro> {
  const f = await db.prepare(`${SELECT_CARRO} WHERE c.id = ? AND c.deleted_at IS NULL`).bind(id).first<FilaCarro>();
  if (!f) error(404, 'No se encontró ese carro. Puede que lo hayan eliminado.');
  return f;
}

async function nombreAgencia(db: D1Database, id: string): Promise<string> {
  const a = await db.prepare('SELECT name FROM agencies WHERE id = ? AND active = 1').bind(id).first<{ name: string }>();
  if (!a) error(400, 'La agencia elegida no existe o está desactivada');
  return a.name;
}

function evento(db: D1Database, carId: string, userId: string, type: string, message: string) {
  return db
    .prepare('INSERT INTO car_events (id, car_id, user_id, type, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(nuevoId(), carId, userId, type, message, ahora());
}

const NOMBRE_ESTADO = Object.fromEntries(ESTADOS_CARRO.map((e) => [e.valor, e.nombre])) as Record<EstadoCarro, string>;

function estadoValido(v: unknown): EstadoCarro {
  const s = String(v ?? 'disponible');
  if (!(s in NOMBRE_ESTADO)) error(400, 'Estado inválido');
  return s as EstadoCarro;
}

/** Lee y valida los campos editables de un carro. */
function camposCarro(b: Record<string, unknown>) {
  const brand = texto(b.brand, 60);
  const model = texto(b.model, 80);
  if (!brand) error(400, 'Escribe la marca');
  if (!model) error(400, 'Escribe el modelo');
  const year = entero(b.year, 'El año', 1950, new Date().getFullYear() + 2);
  return {
    stock_number: texto(b.stock_number, 40),
    vin: texto(b.vin, 40)?.toUpperCase() ?? null,
    plates: texto(b.plates, 20)?.toUpperCase() ?? null,
    brand,
    model,
    version: texto(b.version, 80),
    year,
    color: texto(b.color, 40),
    mileage: entero(b.mileage, 'El kilometraje', 0, 3_000_000),
    transmission: texto(b.transmission, 30),
    price: entero(b.price, 'El precio', 0, 100_000_000),
    status: estadoValido(b.status),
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
  const f = await c.env.DB.prepare('SELECT mime, data FROM photos WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ mime: string; data: ArrayBuffer | number[] }>();
  if (!f) return c.text('No encontrada', 404);
  const bytes = f.data instanceof ArrayBuffer ? new Uint8Array(f.data) : new Uint8Array(f.data);
  return new Response(bytes, {
    headers: { 'Content-Type': f.mime, 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
});

// ---------------------------------------------------------------------------
// Rutas con sesión

carros.use('*', requiereSesion);

carros.get('/', async (c) => {
  const q = c.req.query('q') ?? '';
  const agencia = c.req.query('agencia');
  const estado = c.req.query('estado') ?? 'activos';
  const ubicacion = c.req.query('ubicacion'); // 'transito'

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
    where.push('c.agency_id = ? AND c.transit_id IS NULL');
    params.push(agencia);
  }
  if (ubicacion === 'transito') where.push('c.transit_id IS NOT NULL');
  if (estado === 'activos') where.push("c.status != 'vendido'");
  else if (estado !== 'todos') {
    where.push('c.status = ?');
    params.push(estadoValido(estado));
  }

  const { results } = await c.env.DB.prepare(
    `${SELECT_CARRO} WHERE ${where.join(' AND ')}
      ORDER BY (c.transit_id IS NOT NULL) DESC, c.updated_at DESC LIMIT 300`,
  )
    .bind(...params)
    .all<FilaCarro>();
  return c.json(results.map(aCarro));
});

carros.get('/:id', async (c) => {
  const id = c.req.param('id');
  const f = await buscarCarro(c.env.DB, id);
  const [fotos, historial, creador] = await Promise.all([
    c.env.DB.prepare('SELECT id, created_at FROM photos WHERE car_id = ? ORDER BY created_at').bind(id).all(),
    c.env.DB.prepare(
      `SELECT e.id, e.type, e.message, e.created_at, u.name AS user_name
         FROM car_events e LEFT JOIN users u ON u.id = e.user_id
        WHERE e.car_id = ? ORDER BY e.created_at DESC LIMIT 200`,
    )
      .bind(id)
      .all(),
    f.created_by
      ? c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(f.created_by).first<{ name: string }>()
      : null,
  ]);
  return c.json({
    ...aCarro(f),
    fotos: fotos.results,
    historial: historial.results,
    created_by_name: creador?.name ?? null,
  });
});

carros.post('/', async (c) => {
  exigir(c, 'carros.agregar');
  const b = await c.req.json<Record<string, unknown>>();
  const campos = camposCarro(b);
  const agencyId = texto(b.agency_id, 40);
  if (!agencyId) error(400, 'Elige en qué agencia está el carro');
  const agencia = await nombreAgencia(c.env.DB, agencyId);

  const id = nuevoId();
  const t = ahora();
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO cars (id, stock_number, vin, plates, brand, model, version, year, color, mileage, transmission,
                         price, status, notes, agency_id, search_text, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      campos.notes,
      agencyId,
      textoBusqueda(campos),
      c.var.user.id,
      t,
      t,
    ),
    evento(c.env.DB, id, c.var.user.id, 'creado', `Dio de alta el carro en ${agencia}.`),
  ]);
  return c.json({ id }, 201);
});

carros.put('/:id', async (c) => {
  exigir(c, 'carros.editar');
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  const b = await c.req.json<Record<string, unknown>>();
  const campos = camposCarro({ ...antes, ...b });

  const cambios: string[] = [];
  for (const [k, v] of Object.entries(campos)) {
    if (k === 'status') continue;
    const viejo = (antes as unknown as Record<string, unknown>)[k];
    if ((viejo ?? null) !== (v ?? null)) {
      if (k === 'price') cambios.push(`precio ${fmtPrecio(viejo as number | null)} → ${fmtPrecio(v as number | null)}`);
      else if (k === 'mileage') cambios.push(`kilometraje ${fmtNumero(viejo as number | null)} → ${fmtNumero(v as number | null)} km`);
      else if (k === 'notes') cambios.push('notas');
      else cambios.push(`${ETIQUETAS[k]} "${viejo ?? '—'}" → "${v ?? '—'}"`);
    }
  }

  const sentencias: D1PreparedStatement[] = [];
  if (campos.status !== antes.status) {
    sentencias.push(
      evento(c.env.DB, id, c.var.user.id, 'estado', `Cambió el estado: ${NOMBRE_ESTADO[antes.status]} → ${NOMBRE_ESTADO[campos.status]}.`),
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
    const nombre = await nombreAgencia(c.env.DB, nuevaAgencia);
    agencyId = nuevaAgencia;
    sentencias.push(
      evento(c.env.DB, id, c.var.user.id, 'ubicacion', `Corrigió la ubicación: ${antes.agency_name ?? '—'} → ${nombre}.`),
    );
  }

  if (!sentencias.length) return c.json({ ok: true, sinCambios: true });

  sentencias.unshift(
    c.env.DB.prepare(
      `UPDATE cars SET stock_number = ?, vin = ?, plates = ?, brand = ?, model = ?, version = ?, year = ?, color = ?,
                       mileage = ?, transmission = ?, price = ?, status = ?, notes = ?, agency_id = ?,
                       search_text = ?, updated_at = ?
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
      campos.notes,
      agencyId,
      textoBusqueda(campos),
      ahora(),
      id,
    ),
  );
  await c.env.DB.batch(sentencias);
  return c.json({ ok: true });
});

carros.delete('/:id', async (c) => {
  exigir(c, 'carros.eliminar');
  const id = c.req.param('id');
  const antes = await buscarCarro(c.env.DB, id);
  const sentencias = [
    c.env.DB.prepare('UPDATE cars SET deleted_at = ?, transit_id = NULL, updated_at = ? WHERE id = ?').bind(ahora(), ahora(), id),
    evento(c.env.DB, id, c.var.user.id, 'eliminado', 'Eliminó el carro del inventario.'),
  ];
  if (antes.t_id) {
    sentencias.push(
      c.env.DB.prepare("UPDATE movements SET status = 'cancelado', closed_by = ?, closed_at = ? WHERE id = ?").bind(
        c.var.user.id,
        ahora(),
        antes.t_id,
      ),
    );
  }
  await c.env.DB.batch(sentencias);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Movimientos entre agencias

carros.post('/:id/salida', async (c) => {
  exigir(c, 'carros.mover');
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  if (carro.t_id) error(409, `Este carro ya va en camino a ${carro.t_to_agency_name}.`);

  const b = await c.req.json<Record<string, unknown>>();
  const destino = texto(b.to_agency_id, 40);
  if (!destino) error(400, 'Elige a qué agencia va el carro');
  if (destino === carro.agency_id) error(400, 'El carro ya está en esa agencia');
  const nombreDestino = await nombreAgencia(c.env.DB, destino);

  let driverId = texto(b.driver_id, 40);
  const driverName = driverId ? null : texto(b.driver_name, 120);
  if (!driverId && !driverName) driverId = c.var.user.id;
  let nombreChofer = driverName;
  if (driverId) {
    const d = await c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(driverId).first<{ name: string }>();
    if (!d) error(400, 'La persona elegida no existe');
    nombreChofer = d.name;
  }

  const notas = texto(b.notes, 500);
  const movId = nuevoId();
  const t = ahora();
  const desde = carro.agency_name ? `de ${carro.agency_name} ` : '';
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO movements (id, car_id, from_agency_id, to_agency_id, driver_id, driver_name, status, notes, started_by, started_at)
       VALUES (?, ?, ?, ?, ?, ?, 'transito', ?, ?, ?)`,
    ).bind(movId, id, carro.agency_id, destino, driverId, driverName, notas, c.var.user.id, t),
    c.env.DB.prepare('UPDATE cars SET transit_id = ?, updated_at = ? WHERE id = ? AND transit_id IS NULL').bind(movId, t, id),
    evento(
      c.env.DB,
      id,
      c.var.user.id,
      'salida',
      `Registró la salida ${desde}hacia ${nombreDestino}. Lo lleva ${nombreChofer}.${notas ? ` Nota: ${notas}` : ''}`,
    ),
  ]);
  return c.json({ ok: true, movimiento: movId });
});

carros.post('/:id/llegada', async (c) => {
  exigir(c, 'carros.mover');
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  if (!carro.t_id) error(409, 'Este carro no va en tránsito.');
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const notas = texto(b.notes, 500);
  const t = ahora();
  await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE movements SET status = 'entregado', closed_by = ?, closed_at = ?, close_notes = ? WHERE id = ?",
    ).bind(c.var.user.id, t, notas, carro.t_id),
    c.env.DB.prepare('UPDATE cars SET agency_id = ?, transit_id = NULL, updated_at = ? WHERE id = ?').bind(
      carro.t_to_agency_id,
      t,
      id,
    ),
    evento(
      c.env.DB,
      id,
      c.var.user.id,
      'llegada',
      `Confirmó la llegada a ${carro.t_to_agency_name}.${notas ? ` Nota: ${notas}` : ''}`,
    ),
  ]);
  return c.json({ ok: true });
});

carros.post('/:id/cancelar-salida', async (c) => {
  exigir(c, 'carros.mover');
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  if (!carro.t_id) error(409, 'Este carro no va en tránsito.');
  const t = ahora();
  await c.env.DB.batch([
    c.env.DB.prepare("UPDATE movements SET status = 'cancelado', closed_by = ?, closed_at = ? WHERE id = ?").bind(
      c.var.user.id,
      t,
      carro.t_id,
    ),
    c.env.DB.prepare('UPDATE cars SET transit_id = NULL, updated_at = ? WHERE id = ?').bind(t, id),
    evento(
      c.env.DB,
      id,
      c.var.user.id,
      'cancelado',
      `Canceló el traslado a ${carro.t_to_agency_name}. El carro sigue en ${carro.agency_name ?? 'su agencia'}.`,
    ),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Fotos

carros.post('/:id/fotos', async (c) => {
  const u = c.var.user;
  if (!u.permissions.includes('carros.editar') && !u.permissions.includes('carros.agregar')) {
    error(403, 'No tienes permiso para agregar fotos');
  }
  const id = c.req.param('id');
  const carro = await buscarCarro(c.env.DB, id);
  const mime = (c.req.header('Content-Type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(mime)) error(415, 'Formato de imagen no soportado');
  const datos = await c.req.arrayBuffer();
  if (!datos.byteLength) error(400, 'La foto está vacía');
  if (datos.byteLength > MAX_FOTO) error(413, 'La foto es demasiado grande');

  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE car_id = ?').bind(id).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_FOTOS_POR_CARRO) error(409, `Máximo ${MAX_FOTOS_POR_CARRO} fotos por carro`);

  const fotoId = nuevoId(24);
  const t = ahora();
  const sentencias = [
    c.env.DB.prepare('INSERT INTO photos (id, car_id, mime, data, size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(
      fotoId,
      id,
      mime,
      datos,
      datos.byteLength,
      u.id,
      t,
    ),
    c.env.DB.prepare('UPDATE cars SET updated_at = ? WHERE id = ?').bind(t, id),
  ];
  if (!carro.cover_photo_id) {
    sentencias.push(c.env.DB.prepare('UPDATE cars SET cover_photo_id = ? WHERE id = ?').bind(fotoId, id));
  }
  await c.env.DB.batch(sentencias);
  return c.json({ id: fotoId }, 201);
});

carros.put('/:id/portada', async (c) => {
  exigir(c, 'carros.editar');
  const id = c.req.param('id');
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
  await buscarCarro(c.env.DB, id);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM photos WHERE id = ? AND car_id = ?').bind(foto, id),
    c.env.DB.prepare(
      `UPDATE cars SET cover_photo_id = (SELECT id FROM photos WHERE car_id = ? ORDER BY created_at LIMIT 1), updated_at = ?
        WHERE id = ? AND cover_photo_id = ?`,
    ).bind(id, ahora(), id, foto),
  ]);
  return c.json({ ok: true });
});
