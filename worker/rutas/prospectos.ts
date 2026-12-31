// Seguimiento de clientes: quién pregunta, qué busca, en qué va y cuándo hay que buscarlo otra vez.
import { Hono } from 'hono';
import { cerrada, esEtapaCliente, nombreEtapaCliente, ORIGENES, RAZONES_PERDIDO, telefono10, type EtapaCliente, type Prospecto } from '../../shared/clientes';
import { administraPersonal, esLinea } from '../../shared/roles';
import { normalizar } from '../../shared/texto';
import { misAgencias, veClientes } from '../alcance';
import { modulosApagados } from '../ajustes';
import { requiereSesion } from '../auth';
import { avisar } from '../avisos';
import type { App, Env, UsuarioSesion } from '../tipos';
import { ahora, entero, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';
import { buscarCarro, nombreAgencia } from './carros';

/** El auto `c` le sirve al cliente `l`. */
const CUMPLE = `c.deleted_at IS NULL AND c.status = 'disponible' AND l.want_key IS NOT NULL
  AND instr(' ' || c.search_text, ' ' || l.want_key) > 0
  AND (l.want_kind IS NULL OR l.want_kind = c.condition)
  AND (l.year_min IS NULL OR c.year >= l.year_min)
  AND (l.budget IS NULL OR c.price IS NULL OR c.price <= l.budget)`;

export const SELECT = `
  SELECT l.id, l.agency_id, a.name AS agency_name, l.seller_id, u.name AS seller_name, l.client_name, l.client_phone, l.source, l.stage, l.car_id,
         k.brand || ' ' || k.model || COALESCE(' ' || k.year, '') AS car_label, k.condition AS car_condition, l.want, l.want_kind, l.year_min, l.budget, l.next_on, l.lost_reason,
         l.privacy_at, l.created_at, l.updated_at, l.closed_at,
         CASE WHEN l.closed_at IS NULL THEN (SELECT COUNT(*) FROM cars c WHERE ${CUMPLE}) ELSE 0 END AS coincidencias
    FROM leads l
    JOIN agencies a ON a.id = l.agency_id
    JOIN users u ON u.id = l.seller_id
    LEFT JOIN cars k ON k.id = l.car_id`;

/** De la línea del gerente: por el auto que le interesa al cliente o el tipo que busca. Si todavía no se sabe, cuenta para las dos. */
export const DE_LINEA = 'COALESCE(k.condition, l.want_kind, ?) = ?';

const mas = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const prospectos = new Hono<App>();
prospectos.use('*', requiereSesion);
prospectos.use('*', async (c, next) => {
  if (!veClientes(c.var.user)) error(403, 'El seguimiento de clientes es de los asesores y los gerentes.');
  await next();
});

prospectos.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const jefe = administraPersonal(u);
  const q = c.req.query();
  const w = [q.ver === 'cerrados' ? 'l.closed_at IS NOT NULL' : 'l.closed_at IS NULL'];
  const p: unknown[] = [];
  const mias = jefe ? JSON.stringify(await misAgencias(db, u)) : '[]';
  if (!jefe || q.de === 'mios') (w.push('l.seller_id = ?'), p.push(u.id));
  else {
    const linea = esLinea(u.area) ? u.area : null;
    w.push(`(l.seller_id = ? OR (l.agency_id IN (SELECT value FROM json_each(?))${linea ? ` AND ${DE_LINEA}` : ''}))`);
    p.push(u.id, mias, ...(linea ? [linea, linea] : []));
  }
  // Nombre o teléfono, sin importar acentos ni espacios
  const busca = normalizar(q.q ?? '').slice(0, 60);
  if (q.asesor) (w.push('l.seller_id = ?'), p.push(q.asesor));
  const { results: lista } = await db
    .prepare(`${SELECT} WHERE ${w.join(' AND ')} ORDER BY ${q.ver === 'cerrados' ? 'l.closed_at DESC' : "COALESCE(l.next_on, '9999'), l.updated_at DESC"} LIMIT ${busca ? 5000 : 500}`)
    .bind(...p)
    .all<Prospecto>();
  if (busca) {
    const tel = busca.replace(/\D/g, '');
    const l = lista.filter((x) => normalizar(x.client_name).includes(busca) || (tel.length >= 4 && (x.client_phone ?? '').replace(/\D/g, '').includes(tel)));
    return c.json({ lista: l.slice(0, 20), equipo: [] });
  }
  const equipo = jefe
    ? (
        await db
          .prepare(
            `SELECT l.seller_id AS id, u.name, SUM(l.closed_at IS NULL) AS abiertos, SUM(l.closed_at IS NULL AND l.next_on < ?1) AS atrasados,
                    SUM(l.stage = 'ganado' AND l.closed_at >= ?2) AS ganados, SUM(l.stage = 'perdido' AND l.closed_at >= ?2) AS perdidos
               FROM leads l JOIN users u ON u.id = l.seller_id LEFT JOIN cars k ON k.id = l.car_id WHERE l.agency_id IN (SELECT value FROM json_each(?3))
                AND (?4 IS NULL OR COALESCE(k.condition, l.want_kind, ?4) = ?4)
              GROUP BY l.seller_id ORDER BY atrasados DESC, abiertos DESC`,
          )
          .bind(hoyMexico(), new Date(Date.now() - 30 * 86_400_000).toISOString(), mias, esLinea(u.area) ? u.area : null)
          .all()
      ).results
    : [];
  return c.json({ lista, equipo });
});

type C = { env: Env; var: { user: UsuarioSesion } };
async function buscar(c: C, id: string): Promise<Prospecto> {
  const l = await c.env.DB.prepare(`${SELECT} WHERE l.id = ?`).bind(id).first<Prospecto>();
  if (!l) error(404, 'No se encontró ese cliente');
  const u = c.var.user;
  if (l.seller_id !== u.id && !(administraPersonal(u) && (await misAgencias(c.env.DB, u)).includes(l.agency_id))) error(403, 'A ese cliente lo atiende otro asesor.');
  if (l.seller_id !== u.id && esLinea(u.area) && (l.car_condition ?? l.want_kind ?? u.area) !== u.area) error(403, 'Ese cliente busca un auto de la otra línea: lo ve su gerente.');
  return l;
}

prospectos.get('/:id', async (c) => {
  const db = c.env.DB;
  const l = await buscar(c, c.req.param('id'));
  const [notas, autos] = await db.batch([
    db.prepare('SELECT n.id, n.message, n.created_at, u.name AS user_name FROM lead_notes n LEFT JOIN users u ON u.id = n.user_id WHERE n.lead_id = ? ORDER BY n.created_at DESC, n.rowid DESC LIMIT 100').bind(l.id),
    db
      .prepare(
        `SELECT c.id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.version, c.color, c.price, c.sale_price, c.promo_until, c.cover_photo_id, c.published, a.name AS agency_name
           FROM leads l JOIN cars c ON ${CUMPLE} LEFT JOIN agencies a ON a.id = c.agency_id WHERE l.id = ? AND l.closed_at IS NULL ORDER BY c.price IS NULL, c.price LIMIT 20`,
      )
      .bind(l.id),
  ]);
  return c.json({ ...l, notas: notas.results, autos: autos.results });
});

const nota = (db: D1Database, lead: string, quien: string, m: string, t: string) =>
  db.prepare('INSERT INTO lead_notes (id, lead_id, user_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), lead, quien, m, t);

function campos(b: Record<string, unknown>) {
  const nombre = texto(b.client_name, 120);
  if (!nombre) error(400, 'Escribe el nombre del cliente');
  const tel = texto(b.client_phone, 30);
  if (tel && !telefono10(tel)) error(400, 'El teléfono debe tener 10 dígitos');
  const source = ORIGENES.some((o) => o.clave === b.source) ? (b.source as string) : 'piso';
  const want = texto(b.want, 80);
  return {
    nombre, tel, key: telefono10(tel), source, want, want_key: want ? normalizar(want) || null : null,
    want_kind: b.want_kind === 'nuevo' || b.want_kind === 'seminuevo' ? b.want_kind : null,
    year_min: entero(b.year_min, 'El año', 1950, new Date().getFullYear() + 2),
    budget: entero(b.budget, 'El presupuesto', 1, 100_000_000),
  };
}

/** El mismo teléfono ya está abierto con alguien. */
async function repetido(db: D1Database, key: string | null, e: unknown): Promise<never> {
  if (!/UNIQUE constraint failed: leads\.phone_key/i.test(String((e as Error)?.message ?? e))) throw e;
  const x = await db.prepare('SELECT u.name FROM leads l JOIN users u ON u.id = l.seller_id WHERE l.phone_key = ? AND l.closed_at IS NULL').bind(key).first<{ name: string }>();
  error(409, `Ese teléfono ya está en seguimiento con ${x?.name ?? 'otro asesor'}.`);
}

/** Quién lo atiende: uno mismo o, si es gerente, alguien activo de sus agencias. */
async function elegirAsesor(c: C, pedido: string | null, actual: string) {
  if (!pedido || pedido === actual) return null;
  const u = c.var.user;
  if (!administraPersonal(u)) error(403, 'Solo un gerente puede pasarle un cliente a otro asesor.');
  const v = await c.env.DB
    .prepare("SELECT id, name, agency_id FROM users u WHERE id = ? AND status = 'activo' AND EXISTS (SELECT 1 FROM json_each(u.permissions) p WHERE p.value = 'carros.vender')")
    .bind(pedido)
    .first<{ id: string; name: string; agency_id: string | null }>();
  if (!v?.agency_id || !(await misAgencias(c.env.DB, u)).includes(v.agency_id)) error(400, 'Elige a un asesor activo de tus agencias');
  return v as { id: string; name: string; agency_id: string };
}

prospectos.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const d = campos(b);
  const carId = texto(b.car_id, 40);
  if (carId) await buscarCarro(db, carId);
  const otro = await elegirAsesor(c, texto(b.seller_id, 40), u.id);
  const agencia = otro?.agency_id ?? u.agency_id;
  if (!agencia) error(400, 'Tu cuenta no tiene agencia. Pídele a tu gerente que te la ponga.');
  await nombreAgencia(db, agencia);
  const hoy = hoyMexico();
  const sigue = fechaOpcional(b.next_on, 'Cuándo buscarlo') ?? mas(hoy, 1);
  if (sigue < hoy) error(400, 'Esa fecha ya pasó');
  const id = nuevoId();
  const t = ahora();
  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO leads (id, agency_id, seller_id, client_name, client_phone, phone_key, source, car_id, want, want_key, want_kind, year_min, budget, next_on, privacy_at, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, agencia, otro?.id ?? u.id, d.nombre, d.tel, d.key, d.source, carId, d.want, d.want_key, d.want_kind, d.year_min, d.budget, sigue, b.privacidad === true ? t : null, u.id, t, t),
      nota(db, id, u.id, texto(b.note, 500) ?? 'Empezó el seguimiento.', t),
    ]);
  } catch (e) {
    await repetido(db, d.key, e);
  }
  if (otro) await avisar(c, [otro.id], { kind: 'seguimiento', title: `${u.name} te pasó un cliente: ${d.nombre}`, body: d.want ? `Busca ${d.want}.` : null, link: `/prospectos/${id}` });
  return c.json({ id }, 201);
});

prospectos.put('/:id', async (c) => {
  const db = c.env.DB;
  const l = await buscar(c, c.req.param('id'));
  if (l.closed_at) error(409, 'Ese seguimiento ya se cerró.');
  const b = await c.req.json<Record<string, unknown>>();
  const d = campos(b);
  const otro = await elegirAsesor(c, texto(b.seller_id, 40), l.seller_id);
  const t = ahora();
  try {
    await db.batch([
      db
        .prepare(
          `UPDATE leads SET client_name = ?, client_phone = ?, phone_key = ?, source = ?, want = ?, want_key = ?, want_kind = ?, year_min = ?, budget = ?, seller_id = ?, agency_id = ?, updated_at = ? WHERE id = ?`,
        )
        .bind(d.nombre, d.tel, d.key, d.source, d.want, d.want_key, d.want_kind, d.year_min, d.budget, otro?.id ?? l.seller_id, otro?.agency_id ?? l.agency_id, t, l.id),
      ...(otro ? [nota(db, l.id, c.var.user.id, `Se lo pasó a ${otro.name} (antes lo atendía ${l.seller_name}).`, t)] : []),
    ]);
  } catch (e) {
    await repetido(db, d.key, e);
  }
  if (otro) await avisar(c, [otro.id], { kind: 'seguimiento', title: `${c.var.user.name} te pasó un cliente: ${d.nombre}`, body: d.want ? `Busca ${d.want}.` : null, link: `/prospectos/${l.id}` });
  return c.json({ ok: true });
});

/** Lo que pasó con el cliente: nota, etapa y cuándo volver a buscarlo. */
prospectos.post('/:id/avance', async (c) => {
  const db = c.env.DB;
  const l = await buscar(c, c.req.param('id'));
  const b = await c.req.json<Record<string, unknown>>();
  if (!esEtapaCliente(b.stage)) error(400, 'Elige en qué va el cliente');
  const etapa: EtapaCliente = b.stage;
  if (texto(b.desde, 20) && b.desde !== l.stage) error(409, `Alguien ya lo cambió a «${nombreEtapaCliente(l.stage)}». Revisa antes de guardar.`);
  if (l.closed_at && cerrada(etapa)) error(409, 'Ese seguimiento ya se cerró.');
  const msg = texto(b.note, 500);
  const razon = etapa === 'perdido' ? texto(b.reason, 80) : null;
  if (etapa === 'perdido' && !(razon && RAZONES_PERDIDO.includes(razon))) error(400, 'Di por qué no compró');
  const hoy = hoyMexico();
  const sigue = cerrada(etapa) ? null : fechaOpcional(b.next_on, 'Cuándo buscarlo');
  if (!cerrada(etapa) && !sigue) error(400, 'Elige cuándo lo vas a buscar otra vez');
  if (sigue && sigue < hoy) error(400, 'Esa fecha ya pasó');
  if (etapa === l.stage && !msg && sigue === l.next_on) error(400, 'Escribe qué pasó o cambia la fecha');
  const t = ahora();
  const cambio = etapa === l.stage ? '' : cerrada(etapa) ? (etapa === 'ganado' ? 'Compró. ' : `No compró: ${razon}. `) : l.closed_at ? 'Se volvió a abrir. ' : `Pasó a «${nombreEtapaCliente(etapa)}». `;
  try {
    const [r] = await db.batch([
      db
        .prepare('UPDATE leads SET stage = ?, next_on = ?, lost_reason = ?, closed_at = ?, updated_at = ? WHERE id = ? AND stage = ?')
        .bind(etapa, sigue, razon, cerrada(etapa) ? t : null, t, l.id, l.stage),
      // Solo si el cambio de arriba sí entró (dos personas a la vez)
      db
        .prepare('INSERT INTO lead_notes (id, lead_id, user_id, message, created_at) SELECT ?, ?, ?, ?, ? WHERE changes() > 0')
        .bind(nuevoId(), l.id, c.var.user.id, `${cambio}${msg ?? ''}`.trim() || 'Cambió la fecha para buscarlo.', t),
    ]);
    if (!r.meta.changes) error(409, 'Alguien ya cambió este cliente. Revisa antes de guardar.');
  } catch (e) {
    await repetido(db, telefono10(l.client_phone), e);
  }
  return c.json({ ok: true });
});

prospectos.post('/:id/privacidad', async (c) => {
  const l = await buscar(c, c.req.param('id'));
  const t = ahora();
  if (!l.privacy_at) await c.env.DB.batch([c.env.DB.prepare('UPDATE leads SET privacy_at = ? WHERE id = ?').bind(t, l.id), nota(c.env.DB, l.id, c.var.user.id, 'Se le dio el aviso de privacidad.', t)]);
  return c.json({ ok: true });
});

/**
 * Una cita o una cotización con teléfono entra sola al seguimiento de quien atiende. Si el cliente ya lo lleva otro asesor, no se toca.
 */
export async function seguirCliente(
  db: D1Database,
  d: { nombre: string; tel: string | null; asesor: string; carro: string | null; etapa: 'cita' | 'negociando'; mensaje: string; quien: string; sigue: string },
): Promise<D1PreparedStatement[]> {
  const key = telefono10(d.tel);
  if (!key || (await modulosApagados(db)).includes('prospectos')) return [];
  const t = ahora();
  const manana = mas(d.sigue, 1);
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO leads (id, agency_id, seller_id, client_name, client_phone, phone_key, source, stage, car_id, next_on, created_by, created_at, updated_at)
         SELECT ?, agency_id, id, ?, ?, ?, 'piso', 'nuevo', ?, ?, ?, ?, ? FROM users WHERE id = ? AND agency_id IS NOT NULL`,
      )
      .bind(nuevoId(), d.nombre, d.tel, key, d.carro, manana, d.quien, t, t, d.asesor),
    db
      .prepare(
        `UPDATE leads SET stage = CASE WHEN ?1 = 'cita' AND stage = 'negociando' THEN stage ELSE ?1 END, car_id = COALESCE(?2, car_id), next_on = ?3, updated_at = ?4
          WHERE phone_key = ?5 AND closed_at IS NULL AND seller_id = ?6`,
      )
      .bind(d.etapa, d.carro, manana, t, key, d.asesor),
    db
      .prepare('INSERT INTO lead_notes (id, lead_id, user_id, message, created_at) SELECT ?, id, ?, ?, ? FROM leads WHERE phone_key = ? AND closed_at IS NULL AND seller_id = ?')
      .bind(nuevoId(), d.quien, d.mensaje, t, key, d.asesor),
  ];
}

/** Entró o se liberó un auto: avisa a los asesores que tienen un cliente buscando uno así. */
export async function avisarBuscados(c: { env: Env; executionCtx?: unknown }, autos: string[]) {
  const db = c.env.DB;
  try {
    if ((await modulosApagados(db)).includes('prospectos')) return;
    const { results } = await db
      .prepare(
        `SELECT l.id, l.seller_id, l.client_name, c.id AS car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, a.name AS agencia
           FROM leads l JOIN cars c ON ${CUMPLE} LEFT JOIN agencies a ON a.id = c.agency_id
          WHERE l.closed_at IS NULL AND c.id IN (SELECT value FROM json_each(?)) LIMIT 100`,
      )
      .bind(JSON.stringify(autos))
      .all<Record<string, string>>();
    for (const x of results) {
      await avisar(c, [x.seller_id], { kind: 'busca', title: `Hay un ${x.label} para ${x.client_name}`, body: `Está en ${x.agencia ?? 'otra agencia'}. Es lo que te pidió: búscalo.`, link: `/prospectos/${x.id}`, dedupe: `busca-${x.id}-${x.car_id}` });
    }
  } catch (e) {
    // El auto ya quedó registrado: que falle el aviso no lo echa para atrás
    console.error('No se pudo avisar de un auto buscado', e);
  }
}
