// Avisos a cada persona: aparecen en la campana de la app y, si activó los avisos en su teléfono, como notificación.
import { HORAS_LLAVES, MODULO_DE_AVISO } from '../shared/control';
import { DIAS_AVISO_PAPEL, hora12, MINUTOS_PRUEBA, PAPELES } from '../shared/operacion';
import type { Permiso } from '../shared/permisos';
import { modulosApagados } from './ajustes';
import { enviarPush, pushConfigurado, type Suscripcion } from './push';
import type { Env } from './tipos';
import { ahora, hoyMexico, nuevoId } from './util';

export interface NuevoAviso {
  kind: string;
  title: string;
  body?: string | null;
  link: string;
  /** Mismo recordatorio, una sola vez por persona */
  dedupe?: string;
}
type Contexto = { env: Env; executionCtx?: unknown };

/** Lo que tarda (enviar a los teléfonos) sigue después de responder; en la demo no hay a dónde enviar. */
function despues(c: Contexto, p: Promise<unknown>) {
  try {
    (c.executionCtx as ExecutionContext | undefined)?.waitUntil(p);
  } catch {
    /* sin contexto (demo): sigue solo */
  }
}

/**
 * Deja un aviso a cada persona. Nunca hace fallar lo que lo originó: si algo sale mal, el movimiento ya quedó registrado.
 */
export async function avisar(c: Contexto, para: (string | null | undefined)[], a: NuevoAviso) {
  const ids = [...new Set(para.filter((x): x is string => !!x))];
  if (!ids.length) return;
  const db = c.env.DB;
  try {
    const t = ahora();
    const filas = ids.map((u) => ({ id: nuevoId(), u }));
    await db
      .prepare(
        `INSERT OR IGNORE INTO notices (id, user_id, kind, title, body, link, dedupe, created_at)
         SELECT json_extract(value, '$.id'), json_extract(value, '$.u'), ?, ?, ?, ?, ?, ? FROM json_each(?)`,
      )
      .bind(a.kind, a.title, a.body ?? null, a.link, a.dedupe ?? null, t, JSON.stringify(filas))
      .run();
    if (!pushConfigurado(c.env)) return;
    // Solo a quienes de verdad se les creó (los repetidos se ignoraron arriba)
    const { results: tels } = await db
      .prepare(
        `SELECT s.endpoint, s.p256dh, s.auth FROM push_subs s
          WHERE s.user_id IN (SELECT n.user_id FROM notices n WHERE n.id IN (SELECT json_extract(value, '$.id') FROM json_each(?)))`,
      )
      .bind(JSON.stringify(filas))
      .all<Suscripcion>();
    if (tels.length) despues(c, enviarATodos(c.env, tels, { title: a.title, body: a.body ?? null, link: a.link }));
  } catch (e) {
    console.error('No se pudo dejar el aviso', e);
  }
}

export async function enviarATodos(env: Env, tels: Suscripcion[], a: { title: string; body: string | null; link: string }) {
  const sitio = (await env.DB.prepare("SELECT value FROM settings WHERE key = 'sitio'").first<{ value: string }>())?.value ?? 'https://example.com';
  const r = await Promise.all(tels.map((s) => enviarPush(env, s, a, sitio)));
  const bajas = tels.filter((_, i) => r[i] === 'baja').map((s) => s.endpoint);
  if (bajas.length) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint IN (SELECT value FROM json_each(?))').bind(JSON.stringify(bajas)).run();
  return r;
}

/**
 * Personal activo de una agencia con cierto permiso. Dirección y gerentes generales están en todas: a ellos no se les
 * avisa de cada movimiento (con `todos` sí).
 */
export async function personalDe(db: D1Database, agencia: string | null, permiso: Permiso, o: { linea?: string | null; todos?: boolean; menos?: string } = {}): Promise<string[]> {
  if (!agencia) return [];
  const { results } = await db
    .prepare(
      `SELECT u.id FROM users u
        WHERE u.status = 'activo' AND u.id != ?
          AND (u.agency_id = ? OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = u.id AND x.agency_id = ?))
          AND EXISTS (SELECT 1 FROM json_each(u.permissions) p WHERE p.value = ?)
          ${o.todos ? '' : "AND u.role NOT IN ('director', 'gerente_general')"}
          ${o.linea ? 'AND (u.area IS NULL OR u.area = ?)' : ''}`,
    )
    .bind(o.menos ?? '', agencia, agencia, permiso, ...(o.linea ? [o.linea] : []))
    .all<{ id: string }>();
  return results.map((r) => r.id);
}

const dejarAviso = avisar;
const nombre = (r: { brand: string; model: string; year: number | null }) => `${r.brand} ${r.model}${r.year ? ` ${r.year}` : ''}`;
const HORA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' });

/**
 * Recordatorios que nadie dispara con un botón: apartados que vencen, citas por empezar, pruebas de manejo largas, talleres
 * atrasados y papeles por vencer. Corre cada 15 minutos (wrangler.jsonc, «crons»); cada recordatorio sale una sola vez.
 */
export async function recordatorios(env: Env, o: { siempre?: boolean } = {}) {
  const db = env.DB;
  const c: Contexto = { env };
  // Los módulos apagados no mandan recordatorios
  const apagados = await modulosApagados(db);
  const avisar = async (x: Contexto, para: (string | null | undefined)[], a: NuevoAviso) => {
    if (!apagados.includes(MODULO_DE_AVISO[a.kind] ?? '')) await dejarAviso(x, para, a);
  };
  const ya = Date.now();
  const iso = (ms: number) => new Date(ya + ms).toISOString();
  type Fila = { id: string; brand: string; model: string; year: number | null } & Record<string, string | null>;

  // Llaves que alguien trae desde hace horas y no está usando
  const { results: llaves } = await db
    .prepare(
      `SELECT c.id, c.brand, c.model, c.year, c.key_holder_id, c.key_at FROM cars c
        WHERE c.deleted_at IS NULL AND c.delivered_at IS NULL AND c.transit_id IS NULL AND c.key_holder_id IS NOT NULL AND c.key_at <= ?
          AND NOT EXISTS (SELECT 1 FROM appointments p WHERE p.car_id = c.id AND p.status = 'en_prueba')
          AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.dedupe = 'llaves-' || c.id || '-' || c.key_at)
        LIMIT 60`,
    )
    .bind(iso(-HORAS_LLAVES * 3_600_000))
    .all<Fila>();
  for (const k of llaves) {
    await avisar(c, [k.key_holder_id], {
      kind: 'llaves',
      title: `Traes las llaves del ${nombre(k)}`,
      body: `Las tomaste hace más de ${HORAS_LLAVES} horas. Regrésalas al tablero o anota quién las tiene.`,
      link: '/llaves?de=mias',
      dedupe: `llaves-${k.id}-${k.key_at}`,
    });
  }

  // Pruebas de manejo que ya se tardaron
  const { results: largas } = await db
    .prepare(
      `SELECT p.id, p.car_id, p.seller_id, p.agency_id, p.client_name, u.name AS seller_name, c.brand, c.model, c.year
         FROM appointments p JOIN cars c ON c.id = p.car_id JOIN users u ON u.id = p.seller_id
        WHERE p.status = 'en_prueba' AND p.out_at <= ?`,
    )
    .bind(iso(-MINUTOS_PRUEBA * 60_000))
    .all<Fila>();
  for (const p of largas) {
    const jefes = await personalDe(db, p.agency_id, 'reportes.resolver', { menos: p.seller_id! });
    await avisar(c, [p.seller_id, ...jefes], {
      kind: 'prueba',
      title: `El ${nombre(p)} no ha regresado de la prueba de manejo`,
      body: `Salió hace más de ${MINUTOS_PRUEBA} minutos con ${p.seller_name}.`,
      link: `/carros/${p.car_id}`,
      dedupe: `prueba-${p.id}`,
    });
  }

  // Citas que empiezan en la próxima hora
  const { results: citas } = await db
    .prepare(
      `SELECT p.id, p.kind, p.seller_id, p.client_name, p.starts_at, c.brand, c.model, c.year
         FROM appointments p LEFT JOIN cars c ON c.id = p.car_id
        WHERE p.status = 'agendada' AND p.starts_at > ? AND p.starts_at <= ?`,
    )
    .bind(iso(0), iso(3_600_000))
    .all<Fila>();
  for (const p of citas) {
    await avisar(c, [p.seller_id], {
      kind: 'cita',
      title: `A las ${HORA.format(new Date(p.starts_at!))} llega ${p.client_name}`,
      body: p.brand ? `${p.kind === 'prueba' ? 'Prueba de manejo del' : 'Viene a ver el'} ${nombre(p)}.` : 'Cita en la agencia.',
      link: '/citas',
      dedupe: `cita-${p.id}`,
    });
  }

  // Lo que es por día no se manda de madrugada
  const hora = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  if (!o.siempre && (hora < 9 || hora >= 20)) return;
  const hoy = hoyMexico();

  const { results: porBuscar } = await db
    .prepare('SELECT l.seller_id, COUNT(*) AS n, MIN(l.client_name) AS client_name FROM leads l WHERE l.closed_at IS NULL AND l.next_on <= ? GROUP BY l.seller_id')
    .bind(hoy)
    .all<{ seller_id: string; n: number; client_name: string }>();
  for (const x of porBuscar) {
    await avisar(c, [x.seller_id], {
      kind: 'seguimiento',
      title: x.n === 1 ? `Hoy toca buscar a ${x.client_name}` : `Hoy toca buscar a ${x.n} clientes`,
      body: 'Llámales y anota qué te dijeron.',
      link: '/prospectos',
      dedupe: `seguimiento-${hoy}`,
    });
  }

  const { results: apartados } = await db
    .prepare(
      `SELECT c.id, c.brand, c.model, c.year, c.reserved_by, c.reserved_for, c.reserved_until FROM cars c
        WHERE c.deleted_at IS NULL AND c.status = 'apartado' AND c.reserved_until <= ? AND c.reserved_by IS NOT NULL`,
    )
    .bind(hoy)
    .all<Fila>();
  for (const a of apartados) {
    const vencido = a.reserved_until! < hoy;
    await avisar(c, [a.reserved_by], {
      kind: 'apartado',
      title: `Tu apartado del ${nombre(a)} ${vencido ? 'ya venció' : 'vence hoy'}`,
      body: `${a.reserved_for ? `Cliente: ${a.reserved_for}. ` : ''}Confirma la venta, cambia la fecha o libéralo.`,
      link: `/carros/${a.id}`,
      dedupe: `apartado-${a.id}-${a.reserved_until}-${vencido ? 'v' : 'h'}`,
    });
  }

  const { results: ordenes } = await db
    .prepare(
      `SELECT o.id, o.car_id, o.created_by, o.promised_on, COALESCE(a.name, o.shop_name) AS taller, c.brand, c.model, c.year
         FROM work_orders o JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL LEFT JOIN agencies a ON a.id = o.agency_id
        WHERE o.status = 'abierta' AND o.promised_on < ?`,
    )
    .bind(hoy)
    .all<Fila>();
  for (const x of ordenes) {
    await avisar(c, [x.created_by], {
      kind: 'taller',
      title: `El taller va tarde con el ${nombre(x)}`,
      body: `${x.taller} lo prometió para el ${x.promised_on!.slice(8)}/${x.promised_on!.slice(5, 7)}.`,
      link: `/carros/${x.car_id}`,
      dedupe: `orden-${x.id}-${x.promised_on}`,
    });
  }

  // Guardias: el mismo día y desde la tarde anterior
  const manana = new Date(Date.parse(`${hoy}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const { results: guardias } = await db
    .prepare('SELECT g.id, g.user_id, g.day, g.starts, g.ends, a.name AS agencia FROM guards g JOIN agencies a ON a.id = g.agency_id WHERE g.day = ? OR (g.day = ? AND ?)')
    .bind(hoy, manana, hora >= 16 ? 1 : 0)
    .all<Record<string, string>>();
  for (const g of guardias) {
    const esHoy = g.day === hoy;
    if (esHoy && Number(g.ends.slice(0, 2)) <= hora) continue; // ya pasó
    await avisar(c, [g.user_id], {
      kind: 'guardia',
      title: `${esHoy ? 'Hoy' : 'Mañana'} te toca guardia de ${hora12(g.starts)} a ${hora12(g.ends)}`,
      body: g.agencia,
      link: `/guardias?dia=${g.day}`,
      dedupe: `guardia-${g.id}-${g.user_id}-${esHoy ? 'hoy' : 'antes'}`,
    });
  }

  const limite = new Date(Date.parse(`${hoy}T12:00:00Z`) + DIAS_AVISO_PAPEL * 86_400_000).toISOString().slice(0, 10);
  const { results: papeles } = await db
    .prepare(
      `SELECT p.car_id, p.kind, p.expires_on, c.home_agency_id, c.condition, c.brand, c.model, c.year
         FROM car_papers p JOIN cars c ON c.id = p.car_id AND c.deleted_at IS NULL AND c.status != 'vendido'
        WHERE p.status = 'si' AND p.expires_on <= ?
          AND NOT EXISTS (SELECT 1 FROM notices n WHERE n.dedupe = 'papel-' || p.car_id || '-' || p.kind || '-' || p.expires_on)
        LIMIT 40`,
    )
    .bind(limite)
    .all<Fila>();
  for (const p of papeles) {
    const quienes = await personalDe(db, p.home_agency_id, 'carros.editar', { linea: p.condition });
    await avisar(c, quienes, {
      kind: 'papeles',
      title: `${PAPELES.find((x) => x.clave === p.kind)?.nombre ?? 'Un papel'} del ${nombre(p)} ${p.expires_on! < hoy ? 'ya venció' : 'está por vencer'}`,
      body: `Vence el ${p.expires_on!.slice(8)}/${p.expires_on!.slice(5, 7)}/${p.expires_on!.slice(0, 4)}.`,
      link: `/carros/${p.car_id}`,
      dedupe: `papel-${p.car_id}-${p.kind}-${p.expires_on}`,
    });
  }

  // Los avisos viejos ya leídos se borran para no llenar la base
  await db.prepare('DELETE FROM login_tries WHERE started_at < ?').bind(iso(-86_400_000)).run();
  await db.prepare('DELETE FROM notices WHERE created_at < ?').bind(iso(-60 * 86_400_000)).run();
}
