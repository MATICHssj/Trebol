// Golpes y daños de cada auto, y autos que una agencia le pide a otra.
import { Hono } from 'hono';
import { DANOS, GRAVEDAD, MAX_FOTOS_DANO, nombreDano, nombreZona, ZONAS, type Dano, type Solicitud } from '../../shared/clientes';
import { exigirLinea } from './carros';
import { misAgencias } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import { avisar, personalDe } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, error, fechaOpcional, haceTexto, hoyMexico, nuevoId, texto } from '../util';
import { buscarCarro, claveR2, etiqueta, evento, MAX_FOTO, nombreAgencia, TIPOS_FOTO } from './carros';

const LABEL = `c.brand || ' ' || c.model || COALESCE(' ' || c.year, '')`;

// ---------------------------------------------------------------------------
// Daños

export const danos = new Hono<App>();
danos.use('*', requiereSesion);

const SELECT_DANO = `
  SELECT d.id, d.car_id, ${LABEL} AS car_label, c.color AS car_color, c.plates, a.name AS agency_name, d.zone, d.kind, d.severity, d.notes, d.context,
         f.name AS found_by_name, d.found_at, r.name AS fixed_by_name, d.fixed_at, d.fix_notes,
         (SELECT json_group_array(p.id) FROM damage_photos p WHERE p.damage_id = d.id) AS fotos
    FROM damages d JOIN cars c ON c.id = d.car_id
    LEFT JOIN agencies a ON a.id = c.agency_id
    LEFT JOIN users f ON f.id = d.found_by
    LEFT JOIN users r ON r.id = d.fixed_by`;
const aDano = (f: Omit<Dano, 'fotos'> & { fotos: string }): Dano => ({ ...f, fotos: JSON.parse(f.fotos) as string[] });

/** Los de un auto, o los que faltan por reparar en mis agencias. */
danos.get('/', async (c) => {
  const db = c.env.DB;
  const auto = c.req.query('auto');
  const { results } = auto
    ? await db.prepare(`${SELECT_DANO} WHERE d.car_id = ? ORDER BY d.fixed_at IS NOT NULL, d.found_at DESC LIMIT 60`).bind(auto).all<never>()
    : await db
        .prepare(
          `${SELECT_DANO} WHERE d.fixed_at IS NULL AND c.deleted_at IS NULL AND c.delivered_at IS NULL
             AND (c.agency_id IN (SELECT value FROM json_each(?1)) OR c.home_agency_id IN (SELECT value FROM json_each(?1)))
           ORDER BY CASE d.severity WHEN 'grave' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, d.found_at LIMIT 300`,
        )
        .bind(JSON.stringify(await misAgencias(db, c.var.user)))
        .all<never>();
  return c.json(results.map(aDano));
});

/** Quién lo trajo antes de que se viera el daño: el último traslado, la última prueba de manejo y quién tiene las llaves. */
async function antes(db: D1Database, id: string): Promise<string | null> {
  const [mov, prueba, llaves] = (
    await db.batch<{ quien: string | null; de: string | null; a: string | null; cuando: string; abierto: number }>([
      db
        .prepare(
          `SELECT COALESCE(u.name, m.driver_name) AS quien, o.name AS de, d.name AS a, COALESCE(m.closed_at, m.started_at) AS cuando, m.closed_at IS NULL AS abierto
             FROM movements m LEFT JOIN users u ON u.id = m.driver_id LEFT JOIN agencies o ON o.id = m.from_agency_id LEFT JOIN agencies d ON d.id = m.to_agency_id
            WHERE m.car_id = ? AND m.status != 'cancelado' ORDER BY m.started_at DESC LIMIT 1`,
        )
        .bind(id),
      db
        .prepare(`SELECT u.name AS quien, COALESCE(p.back_at, p.out_at) AS cuando, p.back_at IS NULL AS abierto FROM appointments p JOIN users u ON u.id = p.seller_id WHERE p.car_id = ? AND p.out_at IS NOT NULL ORDER BY p.out_at DESC LIMIT 1`)
        .bind(id),
      db.prepare('SELECT u.name AS quien, c.key_at AS cuando FROM cars c JOIN users u ON u.id = c.key_holder_id WHERE c.id = ?').bind(id),
    ])
  ).map((r) => r.results[0]);
  const partes = [
    mov && `Último traslado: ${mov.quien ?? 'alguien'}, de ${mov.de ?? 'otro lugar'} a ${mov.a} (${mov.abierto ? 'va en camino' : `llegó ${haceTexto(mov.cuando)}`}).`,
    prueba && `Última prueba de manejo: con ${prueba.quien} (${prueba.abierto ? 'sigue afuera' : `regresó ${haceTexto(prueba.cuando)}`}).`,
    llaves && `Las llaves las tiene ${llaves.quien}.`,
  ].filter(Boolean);
  return partes.length ? partes.join(' ') : null;
}

danos.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!['carros.mover', 'carros.editar', 'carros.vender', 'caseta.revisar', 'autos.preparar', 'taller.trabajar'].some((p) => (u.permissions as string[]).includes(p))) error(403, 'No tienes permiso para anotar daños.');
  const b = await c.req.json<Record<string, unknown>>();
  const carro = await buscarCarro(db, texto(b.car_id, 40) ?? '');
  if (carro.delivered_at) error(409, 'Ese auto ya se entregó a su dueño.');
  const zona = ZONAS.find((z) => z.clave === b.zone);
  const tipo = DANOS.find((z) => z.clave === b.kind);
  const grave = GRAVEDAD.find((z) => z.clave === b.severity);
  if (!zona) error(400, 'Elige en qué parte del auto está');
  if (!tipo) error(400, 'Elige qué tiene');
  if (!grave) error(400, 'Elige qué tan grave es');
  const notas = texto(b.notes, 500);
  const id = nuevoId();
  const t = ahora();
  await db.batch([
    db
      .prepare('INSERT INTO damages (id, car_id, agency_id, zone, kind, severity, notes, context, found_by, found_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, carro.id, carro.agency_id, zona.clave, tipo.clave, grave.clave, notas, await antes(db, carro.id), u.id, t),
    evento(db, carro.id, u.id, 'dano', `Anotó un daño: ${tipo.nombre.toLowerCase()}, ${zona.nombre.toLowerCase()} (${grave.nombre.toLowerCase()}).${notas ? ` Nota: ${notas}` : ''}`),
  ]);
  const jefes = [
    ...(await personalDe(db, carro.agency_id, 'reportes.resolver', { linea: carro.condition, menos: u.id })),
    ...(await personalDe(db, carro.home_agency_id, 'reportes.resolver', { linea: carro.condition, menos: u.id })),
  ];
  await avisar(c, jefes, { kind: 'dano', title: `${tipo.nombre} en el ${etiqueta(carro)}`, body: `${zona.nombre}. Lo anotó ${u.name}${carro.agency_name ? ` en ${carro.agency_name}` : ''}.`, link: `/carros/${carro.id}` });
  return c.json({ id }, 201);
});

async function buscarDano(db: D1Database, id: string) {
  const d = await db.prepare('SELECT * FROM damages WHERE id = ?').bind(id).first<{ id: string; car_id: string; zone: string; kind: string; found_by: string; fixed_at: string | null }>();
  if (!d) error(404, 'No se encontró ese daño');
  return d;
}

danos.post('/:id/fotos', async (c) => {
  const db = c.env.DB;
  const d = await buscarDano(db, c.req.param('id'));
  if (d.found_by !== c.var.user.id && !c.var.user.permissions.includes('carros.editar')) error(403, 'Las fotos las sube quien anotó el daño o un gerente.');
  if (d.fixed_at) error(409, 'Ese daño ya se marcó como reparado.');
  const mime = (c.req.header('Content-Type') ?? '').split(';')[0].trim();
  if (!TIPOS_FOTO.includes(mime)) error(415, 'La foto debe ser JPG, PNG o WebP');
  const foto = await c.req.arrayBuffer();
  if (!foto.byteLength) error(400, 'La foto está vacía');
  if (foto.byteLength > MAX_FOTO) error(413, 'La foto es demasiado grande (máximo 1.8 MB)');
  const n = await db.prepare('SELECT COUNT(*) AS n FROM damage_photos WHERE damage_id = ?').bind(d.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= MAX_FOTOS_DANO) error(400, `Ya tiene ${MAX_FOTOS_DANO} fotos.`);
  const id = nuevoId(20);
  if (c.env.FOTOS) await c.env.FOTOS.put(claveR2(id), foto, { httpMetadata: { contentType: mime } });
  await db
    .prepare('INSERT INTO damage_photos (id, damage_id, mime, data, size, created_by, created_at, r2) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, d.id, mime, c.env.FOTOS ? new ArrayBuffer(0) : foto, foto.byteLength, c.var.user.id, ahora(), c.env.FOTOS ? 1 : 0)
    .run();
  return c.json({ id }, 201);
});

danos.post('/:id/reparado', async (c) => {
  exigir(c, 'carros.editar');
  const db = c.env.DB;
  const d = await buscarDano(db, c.req.param('id'));
  const carro = await buscarCarro(db, d.car_id);
  exigirLinea(c, carro.condition, 'marcar reparados');
  const notas = texto((await c.req.json<Record<string, unknown>>()).notes, 300);
  const r = await db.prepare('UPDATE damages SET fixed_at = ?, fixed_by = ?, fix_notes = ? WHERE id = ? AND fixed_at IS NULL').bind(ahora(), c.var.user.id, notas, d.id).run();
  if (!r.meta.changes) error(409, 'Ya estaba marcado como reparado.');
  await evento(db, d.car_id, c.var.user.id, 'dano', `Marcó como reparado: ${nombreDano(d.kind).toLowerCase()}, ${nombreZona(d.zone).toLowerCase()}.${notas ? ` Nota: ${notas}` : ''}`).run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Pedir un auto a otra agencia

export const solicitudes = new Hono<App>();
solicitudes.use('*', requiereSesion);

const SELECT_SOL = `
  SELECT s.id, s.car_id, ${LABEL} AS car_label, c.color AS car_color, c.status AS car_status, c.condition, s.from_agency_id, o.name AS from_agency_name, s.to_agency_id,
         d.name AS to_agency_name, s.needed_on, s.notes, s.status, s.answer, s.created_by, u.name AS created_by_name, s.created_at, r.name AS answered_by_name, s.answered_at
    FROM car_requests s JOIN cars c ON c.id = s.car_id
    JOIN agencies o ON o.id = s.from_agency_id JOIN agencies d ON d.id = s.to_agency_id
    JOIN users u ON u.id = s.created_by LEFT JOIN users r ON r.id = s.answered_by`;
type FilaSol = Solicitud & { condition: string };
const puedes = (s: FilaSol, u: UsuarioSesion, mias: string[]) => {
  const jefe = u.permissions.includes('reportes.resolver');
  return {
    puede_responder: s.status === 'pendiente' && jefe && mias.includes(s.from_agency_id) && (!u.area || u.area === s.condition),
    puede_cancelar: (s.status === 'pendiente' || s.status === 'aceptada') && (s.created_by === u.id || (jefe && mias.includes(s.to_agency_id))),
  };
};

solicitudes.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const mias = await misAgencias(db, u);
  const auto = c.req.query('auto');
  const abiertas = "s.status IN ('pendiente', 'aceptada')";
  const { results } = await db
    .prepare(
      `${SELECT_SOL} WHERE (s.from_agency_id IN (SELECT value FROM json_each(?1)) OR s.to_agency_id IN (SELECT value FROM json_each(?1)) OR s.created_by = ?2)
         ${auto ? `AND ${abiertas} AND s.car_id = ?3` : ''} ORDER BY ${abiertas} DESC, s.created_at DESC LIMIT 200`,
    )
    .bind(JSON.stringify(mias), u.id, ...(auto ? [auto] : []))
    .all<FilaSol>();
  return c.json(results.map((s) => ({ ...s, ...puedes(s, u, mias) })));
});

solicitudes.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!u.permissions.includes('carros.mover') && !u.permissions.includes('carros.vender')) error(403, 'No tienes permiso para pedir autos.');
  const b = await c.req.json<Record<string, unknown>>();
  const carro = await buscarCarro(db, texto(b.car_id, 40) ?? '');
  const para = texto(b.to_agency_id, 40) ?? u.agency_id;
  if (!para || !(await misAgencias(db, u)).includes(para)) error(400, 'Elige para cuál de tus agencias lo pides');
  if (carro.status !== 'disponible') error(409, 'Solo se piden autos disponibles.');
  if (carro.t_id) error(409, `Ese auto va en camino a ${carro.t_to_agency_name}. Pídelo cuando llegue.`);
  if (!carro.agency_id || (carro.agency_kind !== 'agencia' && carro.agency_kind !== 'bodega')) error(409, `Está en ${carro.agency_name ?? 'un lugar externo'}. Pídelo cuando regrese a una agencia.`);
  if (carro.agency_id === para) error(400, 'Ese auto ya está en esa agencia');
  const nombrePara = await nombreAgencia(db, para);
  const cuando = fechaOpcional(b.needed_on, 'Para cuándo');
  if (cuando && cuando < hoyMexico()) error(400, 'Esa fecha ya pasó');
  const notas = texto(b.notes, 300);
  const id = nuevoId();
  try {
    await db.batch([
      db
        .prepare('INSERT INTO car_requests (id, car_id, from_agency_id, to_agency_id, needed_on, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, carro.id, carro.agency_id, para, cuando, notas, u.id, ahora()),
      evento(db, carro.id, u.id, 'solicitud', `Lo pidió para ${nombrePara}.`),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String((e as Error)?.message ?? e))) error(409, `Ese auto ya está pedido para ${nombrePara}.`);
    throw e;
  }
  // Si esa agencia no tiene gerente, le llega a Dirección
  let jefes = await personalDe(db, carro.agency_id, 'reportes.resolver', { linea: carro.condition, menos: u.id });
  if (!jefes.length) jefes = await personalDe(db, carro.agency_id, 'reportes.resolver', { todos: true, menos: u.id });
  await avisar(c, jefes, { kind: 'solicitud', title: `${nombrePara} pide el ${etiqueta(carro)}`, body: `Lo pide ${u.name}.${notas ? ` ${notas}` : ''} Di si lo pueden mandar.`, link: '/solicitudes' });
  return c.json({ id }, 201);
});

solicitudes.post('/:id/:que', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const que = c.req.param('que');
  const s = await db.prepare(`${SELECT_SOL} WHERE s.id = ?`).bind(c.req.param('id')).first<FilaSol>();
  if (!s) error(404, 'No se encontró esa solicitud');
  const p = puedes(s, u, await misAgencias(db, u));
  const b = await c.req.json<Record<string, unknown>>();
  const nota = texto(b.answer, 300);
  if (que === 'responder') {
    if (s.status !== 'pendiente') error(409, `Esa solicitud ya está ${s.status}.`);
    if (!p.puede_responder) error(403, `La responde un gerente de ${s.from_agency_name}.`);
    const si = b.si === true;
    if (!si && !nota) error(400, 'Escribe por qué no se puede mandar');
    if (si) {
      const carro = await buscarCarro(db, s.car_id);
      if (carro.status !== 'disponible') error(409, 'Ese auto ya no está disponible.');
      if (carro.agency_id !== s.from_agency_id || carro.t_id) error(409, 'Ese auto ya no está en tu agencia.');
    }
    try {
      const [r] = await db.batch([
        db.prepare("UPDATE car_requests SET status = ?, answer = ?, answered_by = ?, answered_at = ? WHERE id = ? AND status = 'pendiente'").bind(si ? 'aceptada' : 'rechazada', nota, u.id, ahora(), s.id),
      ]);
      if (!r.meta.changes) error(409, 'Alguien ya la respondió.');
    } catch (e) {
      if (/UNIQUE/i.test(String((e as Error)?.message ?? e))) error(409, 'Ese auto ya se le prometió a otra agencia.');
      throw e;
    }
    await evento(db, s.car_id, u.id, 'solicitud', si ? `Aceptó mandarlo a ${s.to_agency_name}.` : `No aceptó mandarlo a ${s.to_agency_name}. Motivo: ${nota}`).run();
    await avisar(c, [s.created_by], {
      kind: 'solicitud',
      title: si ? `Sí te mandan el ${s.car_label}` : `No te pueden mandar el ${s.car_label}`,
      body: nota ?? `Lo aceptó ${u.name} de ${s.from_agency_name}.`,
      link: '/solicitudes',
    });
  } else if (que === 'cancelar') {
    if (s.status !== 'pendiente' && s.status !== 'aceptada') error(409, `Esa solicitud ya está ${s.status}.`);
    if (!p.puede_cancelar) error(403, 'La cancela quien la hizo o su gerente.');
    const r = await db.prepare("UPDATE car_requests SET status = 'cancelada' WHERE id = ? AND status IN ('pendiente', 'aceptada')").bind(s.id).run();
    if (!r.meta.changes) error(409, 'Esa solicitud acaba de cambiar.');
    await evento(db, s.car_id, u.id, 'solicitud', `Canceló el pedido para ${s.to_agency_name}.`).run();
  } else error(404, 'Ruta no encontrada');
  return c.json({ ok: true });
});
