// Avalúos de autos que un cliente quiere dejar a cuenta: revisión punto por punto, fotos, oferta y respuesta del cliente.
import { Hono } from 'hono';
import { PUNTOS_AVALUO, type PuntosAvaluo } from '../../shared/operacion';
import { motivoNoLinea } from '../../shared/reglas';
import { administraPersonal } from '../../shared/roles';
import type { Avaluo, AvaluoDetalle, EstadoAvaluo, Foto } from '../../shared/tipos';
import { misAgencias, veClientes } from '../alcance';
import { modulosApagados } from '../ajustes';
import { requiereSesion } from '../auth';
import { avisar, personalDe } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, entero, error, fmtPrecio, nuevoId, texto } from '../util';
import { avisarBuscados } from './prospectos';
import { clavePlacas, limpiarVin } from '../../shared/vin';
import { agenciaResponsable, buscarRepetido, claveR2, etiqueta, evento, MAX_FOTO, textoBusqueda, TIPOS_FOTO, empezarPreparacion } from './carros';

export const SELECT = `
  SELECT v.id, v.agency_id, a.name AS agency_name, v.client_name, v.client_phone, v.brand, v.model, v.version, v.year, v.color, v.mileage, v.transmission,
         v.plates, v.vin, v.points, v.notes, v.repairs, v.offer, v.status, v.created_by, cu.name AS created_by_name, v.created_at, v.updated_at,
         ou.name AS offered_by_name, v.offered_at, xu.name AS closed_by_name, v.closed_at, v.close_notes, v.car_id,
         COALESCE((SELECT f.id FROM appraisal_photos f WHERE f.appraisal_id = v.id ORDER BY f.created_at LIMIT 1), c.cover_photo_id) AS portada
    FROM appraisals v
    JOIN agencies a ON a.id = v.agency_id
    LEFT JOIN users cu ON cu.id = v.created_by
    LEFT JOIN users ou ON ou.id = v.offered_by
    LEFT JOIN users xu ON xu.id = v.closed_by
    LEFT JOIN cars c ON c.id = v.car_id AND c.deleted_at IS NULL`;

export type FilaAvaluo = Omit<Avaluo, 'points'> & { points: string };
export function aAvaluo(f: FilaAvaluo): Avaluo {
  let points: PuntosAvaluo = {};
  try {
    points = JSON.parse(f.points) as PuntosAvaluo;
  } catch {
    /* sin puntos */
  }
  return { ...f, points };
}

/** Revisar y ofrecer es de quien da de alta seminuevos (valuador o gerente). */
export const puedeValuar = (u: UsuarioSesion) => u.permissions.includes('carros.agregar') && !motivoNoLinea(u, 'seminuevo');

/** Los de toda la agencia los ven valuadores y gerentes; un asesor, los que pidió. */
const veTodos = (u: UsuarioSesion) => puedeValuar(u) || administraPersonal(u);

export const avaluos = new Hono<App>();
avaluos.use('*', requiereSesion);
avaluos.use('*', async (c, next) => {
  if (!puedeValuar(c.var.user) && !veClientes(c.var.user)) error(403, 'Los avalúos los ven valuadores, asesores y gerentes.');
  await next();
});

async function buscar(c: { env: { DB: D1Database }; var: { user: UsuarioSesion } }, id: string): Promise<Avaluo> {
  const f = await c.env.DB.prepare(`${SELECT} WHERE v.id = ?`).bind(id).first<FilaAvaluo>();
  if (!f) error(404, 'No se encontró ese avalúo');
  const u = c.var.user;
  if (f.created_by !== u.id && !(veTodos(u) && (await misAgencias(c.env.DB, u)).includes(f.agency_id))) error(403, 'Ese avalúo lo lleva otra persona.');
  return aAvaluo(f);
}

avaluos.get('/', async (c) => {
  const mias = veTodos(c.var.user) ? await misAgencias(c.env.DB, c.var.user) : [];
  const abiertos = c.req.query('estado') !== 'cerrados';
  const { results } = await c.env.DB.prepare(
    `${SELECT} WHERE v.status ${abiertos ? 'IN' : 'NOT IN'} ('revision', 'ofrecido') AND (v.created_by = ? OR v.agency_id IN (SELECT value FROM json_each(?)))
      ORDER BY v.updated_at DESC LIMIT 200`,
  )
    .bind(c.var.user.id, JSON.stringify(mias))
    .all<FilaAvaluo>();
  return c.json(results.map(aAvaluo));
});

avaluos.get('/:id', async (c) => {
  const v = await buscar(c, c.req.param('id'));
  const { results } = await c.env.DB.prepare(
    v.car_id ? 'SELECT id, created_at FROM photos WHERE car_id = ? ORDER BY created_at LIMIT 40' : 'SELECT id, created_at FROM appraisal_photos WHERE appraisal_id = ? ORDER BY created_at',
  )
    .bind(v.car_id ?? v.id)
    .all<Foto>();
  const r: AvaluoDetalle = { ...v, fotos: results };
  return c.json(r);
});

function datos(b: Record<string, unknown>) {
  const brand = texto(b.brand, 60);
  const model = texto(b.model, 80);
  const cliente = texto(b.client_name, 120);
  if (!cliente) error(400, 'Escribe el nombre del cliente');
  if (!brand) error(400, 'Escribe la marca');
  if (!model) error(400, 'Escribe el modelo');
  return {
    client_name: cliente,
    client_phone: texto(b.client_phone, 30),
    brand,
    model,
    version: texto(b.version, 80),
    year: entero(b.year, 'El año', 1950, new Date().getFullYear() + 2),
    color: texto(b.color, 40),
    mileage: entero(b.mileage, 'El kilometraje', 0, 3_000_000),
    transmission: texto(b.transmission, 30),
    plates: texto(b.plates, 20)?.toUpperCase() ?? null,
    vin: limpiarVin(texto(b.vin, 40)) || null,
  };
}

avaluos.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const d = datos(b);
  const agencia = texto(b.agency_id, 40) ?? u.agency_id;
  if (!agencia) error(400, 'Elige en qué agencia está el cliente');
  await agenciaResponsable(db, agencia);
  const id = nuevoId();
  const t = ahora();
  const claves = Object.keys(d) as (keyof typeof d)[];
  await db
    .prepare(`INSERT INTO appraisals (id, agency_id, created_by, created_at, updated_at, ${claves.join(', ')}) VALUES (?, ?, ?, ?, ?, ${claves.map(() => '?').join(', ')})`)
    .bind(id, agencia, u.id, t, t, ...claves.map((k) => d[k]))
    .run();
  await avisar(c, await personalDe(db, agencia, 'carros.agregar', { linea: 'seminuevo', menos: u.id }), {
    kind: 'avaluo',
    title: `Hay un auto por valuar: ${etiqueta(d)}`,
    body: `Lo pidió ${u.name} para ${d.client_name}.`,
    link: `/avaluos/${id}`,
  });
  return c.json({ id }, 201);
});

const YA_CERRADO = 'Ese avalúo ya está cerrado.';
const abierto = (v: Avaluo) => {
  if (v.status === 'aceptado' || v.status === 'rechazado') error(409, YA_CERRADO);
};

/** Datos del auto y del cliente, y la revisión punto por punto. */
avaluos.put('/:id', async (c) => {
  const u = c.var.user;
  const v = await buscar(c, c.req.param('id'));
  abierto(v);
  const b = await c.req.json<Record<string, unknown>>();
  const d = datos({ ...v, ...b });
  const claves = Object.keys(d) as (keyof typeof d)[];
  const sets = claves.map((k) => `${k} = ?`);
  const vals: unknown[] = claves.map((k) => d[k]);
  if (b.points !== undefined || b.notes !== undefined || b.repairs !== undefined) {
    if (!puedeValuar(u)) error(403, 'La revisión la hace el valuador o un gerente.');
    const pedidos = (b.points ?? v.points) as Record<string, { v?: unknown; n?: unknown }>;
    const puntos: PuntosAvaluo = {};
    for (const p of PUNTOS_AVALUO) {
      const x = pedidos?.[p.clave];
      if (x && (x.v === 'bien' || x.v === 'regular' || x.v === 'mal')) puntos[p.clave] = { v: x.v, ...(texto(x.n, 200) ? { n: texto(x.n, 200)! } : {}) };
    }
    sets.push('points = ?', 'notes = ?', 'repairs = ?');
    vals.push(JSON.stringify(puntos), texto(b.notes ?? v.notes, 1000), entero(b.repairs ?? v.repairs, 'Arreglos', 0, 10_000_000));
  }
  await c.env.DB.prepare(`UPDATE appraisals SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`)
    .bind(...vals, ahora(), v.id)
    .run();
  return c.json({ ok: true });
});

/** Cuánto se ofrece. Se puede cambiar mientras el cliente no contesta. */
avaluos.post('/:id/oferta', async (c) => {
  const u = c.var.user;
  if (!puedeValuar(u)) error(403, 'La oferta la pone el valuador o un gerente.');
  const v = await buscar(c, c.req.param('id'));
  abierto(v);
  const falta = PUNTOS_AVALUO.filter((p) => !v.points[p.clave]);
  if (falta.length) error(409, `Antes de ofrecer, revisa: ${falta.map((p) => p.nombre.toLowerCase()).join(', ')}.`);
  const b = await c.req.json<Record<string, unknown>>();
  const oferta = entero(b.offer, 'La oferta', 1, 100_000_000);
  if (oferta === null) error(400, 'Escribe cuánto se ofrece');
  const t = ahora();
  await c.env.DB.prepare("UPDATE appraisals SET offer = ?, status = 'ofrecido', offered_by = ?, offered_at = ?, updated_at = ? WHERE id = ? AND status IN ('revision', 'ofrecido')").bind(oferta, u.id, t, t, v.id).run();
  if (v.created_by !== u.id) {
    await avisar(c, [v.created_by], {
      kind: 'avaluo',
      title: `Ya hay oferta por el ${etiqueta(v)} de ${v.client_name}`,
      body: `${fmtPrecio(oferta)}. Pregúntale al cliente y registra su respuesta.`,
      link: `/avaluos/${v.id}`,
    });
  }
  return c.json({ ok: true });
});

/** El cliente aceptó (el auto pasa al inventario) o no. */
avaluos.post('/:id/respuesta', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const v = await buscar(c, c.req.param('id'));
  abierto(v);
  const b = await c.req.json<Record<string, unknown>>();
  const notas = texto(b.notes, 300);
  const t = ahora();
  const estado: EstadoAvaluo = b.acepta === true ? 'aceptado' : 'rechazado';
  if (estado === 'rechazado') {
    const r = await db
      .prepare("UPDATE appraisals SET status = ?, closed_by = ?, closed_at = ?, close_notes = ?, updated_at = ? WHERE id = ? AND status IN ('revision', 'ofrecido')")
      .bind(estado, u.id, t, notas, t, v.id)
      .run();
    if (!r.meta.changes) error(409, YA_CERRADO);
    return c.json({ ok: true });
  }
  if (v.status !== 'ofrecido' || !v.offer) error(409, 'Todavía no hay una oferta del valuador.');
  // El cliente aceptó lo que se veía en pantalla: si la oferta cambió, hay que volver a preguntarle
  if (typeof b.offer === 'number' && b.offer !== v.offer) error(409, `La oferta cambió a ${fmtPrecio(v.offer)}. Confírmala con el cliente.`);
  // Todo seminuevo entra con sus placas
  const placas = v.plates ?? texto(b.plates, 20)?.toUpperCase() ?? null;
  if (clavePlacas(placas).length < 4) error(400, 'Escribe las placas del auto para que entre al inventario.');
  v.plates = placas;
  const dup = await buscarRepetido(db, v.vin, v.plates);
  if (dup) error(409, `Ya hay un auto en el inventario con ese VIN o esas placas: ${etiqueta(dup)}.`);
  await agenciaResponsable(db, v.agency_id);
  const carId = nuevoId();
  const carro = {
    brand: v.brand, model: v.model, version: v.version, year: v.year, color: v.color, plates: v.plates, vin: v.vin, stock_number: null, transmission: v.transmission,
    condition: 'seminuevo', notes: v.notes,
  };
  const mudar = `FROM appraisal_photos WHERE appraisal_id = ?`;
  const pasar = [
    // Si alguien más ya registró la respuesta no se inserta el auto, y lo que sigue falla completo
    db
      .prepare(
        `INSERT INTO cars (id, vin, plates, brand, model, version, year, color, mileage, transmission, status, condition, notes, agency_id, home_agency_id, cost,
                           seen_at, seen_by, seen_agency_id, search_text, created_by, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'disponible', 'seminuevo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM appraisals WHERE id = ? AND status = 'ofrecido'`,
      )
      .bind(
        carId, v.vin, v.plates, v.brand, v.model, v.version, v.year, v.color, v.mileage, v.transmission, v.notes, v.agency_id, v.agency_id, v.offer,
        t, u.id, v.agency_id, textoBusqueda(carro), u.id, t, t, v.id,
      ),
    db.prepare(`INSERT INTO photos (id, car_id, mime, data, size, created_by, created_at, r2) SELECT id, ?, mime, data, size, created_by, created_at, r2 ${mudar}`).bind(carId, v.id),
    db.prepare('DELETE FROM appraisal_photos WHERE appraisal_id = ?').bind(v.id),
    db.prepare('UPDATE cars SET cover_photo_id = (SELECT id FROM photos WHERE car_id = ?1 ORDER BY created_at LIMIT 1) WHERE id = ?1').bind(carId),
    // Hay que juntarle sus papeles
    db
      .prepare("INSERT INTO car_papers (car_id, kind, status, updated_by, updated_at) SELECT ?, value, 'falta', ?, ? FROM json_each('[\"factura\",\"circulacion\",\"tenencia\",\"verificacion\",\"llave2\"]')")
      .bind(carId, u.id, t),
    db
      .prepare('UPDATE appraisals SET status = ?, closed_by = ?, closed_at = ?, close_notes = ?, car_id = ?, updated_at = ? WHERE id = ?')
      .bind(estado, u.id, t, notas, carId, t, v.id),
    evento(db, carId, u.id, 'creado', `Entró al inventario: un cliente lo dejó a cuenta en ${v.agency_name} (lo valuó ${v.offered_by_name ?? 'el valuador'}).`),
    ...((await modulosApagados(db)).includes('preparacion') ? [] : [empezarPreparacion(db, carId, u.id, t)]),
  ];
  try {
    await db.batch(pasar);
  } catch (e) {
    if (/FOREIGN KEY/i.test(String((e as Error)?.message ?? e))) error(409, YA_CERRADO);
    throw e;
  }
  await avisar(c, await personalDe(db, v.agency_id, 'carros.editar', { linea: 'seminuevo', menos: u.id }), {
    kind: 'avaluo',
    title: `Entró al inventario: ${etiqueta(v)}`,
    body: 'El cliente aceptó la oferta. Falta ponerle precio y juntar sus papeles.',
    link: `/carros/${carId}`,
  });
  await avisarBuscados(c, [carId]);
  return c.json({ ok: true, car_id: carId });
});

avaluos.post('/:id/fotos', async (c) => {
  const v = await buscar(c, c.req.param('id'));
  abierto(v);
  const mime = (c.req.header('Content-Type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(mime)) error(415, 'La foto debe ser JPG, PNG o WebP');
  const datosFoto = await c.req.arrayBuffer();
  if (!datosFoto.byteLength) error(400, 'La foto está vacía');
  if (datosFoto.byteLength > MAX_FOTO) error(413, 'La foto es demasiado grande (máximo 1.8 MB)');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM appraisal_photos WHERE appraisal_id = ?').bind(v.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 15) error(400, 'Este avalúo ya tiene 15 fotos.');
  const id = nuevoId(20);
  if (c.env.FOTOS) await c.env.FOTOS.put(claveR2(id), datosFoto, { httpMetadata: { contentType: mime } });
  await c.env.DB.batch([
    c.env.DB
      .prepare('INSERT INTO appraisal_photos (id, appraisal_id, mime, data, size, created_by, created_at, r2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, v.id, mime, c.env.FOTOS ? new ArrayBuffer(0) : datosFoto, datosFoto.byteLength, c.var.user.id, ahora(), c.env.FOTOS ? 1 : 0),
    c.env.DB.prepare('UPDATE appraisals SET updated_at = ? WHERE id = ?').bind(ahora(), v.id),
  ]);
  return c.json({ id }, 201);
});

avaluos.delete('/:id/fotos/:foto', async (c) => {
  const v = await buscar(c, c.req.param('id'));
  abierto(v);
  const foto = c.req.param('foto');
  const f = await c.env.DB.prepare('SELECT r2 FROM appraisal_photos WHERE id = ? AND appraisal_id = ?').bind(foto, v.id).first<{ r2: number }>();
  if (!f) error(404, 'Esa foto ya no está');
  await c.env.DB.prepare('DELETE FROM appraisal_photos WHERE id = ?').bind(foto).run();
  if (f.r2) await c.env.FOTOS?.delete(claveR2(foto));
  return c.json({ ok: true });
});
