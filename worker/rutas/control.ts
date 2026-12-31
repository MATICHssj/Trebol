// Control de salidas en caseta, preparación para la venta, rotación, resultados y configuración de la copia.
import { Hono } from 'hono';
import {
  costoParado, decidirPaso, diasDesdeAlta, ETAPAS, HORAS_LLAVES, esEtapa, esModulo, MODULOS, nombreEtapa, PREPARACION_INICIAL, rangoDe, ROTACION_INICIAL,
  type AjustesPreparacion, type AjustesRotacion,
} from '../../shared/control';
import { PRIVACIDAD_INICIAL } from '../../shared/clientes';
import { administraPersonal, alcanceTotal, esLinea } from '../../shared/roles';
import { guardarAjuste, leerAjuste, modulosApagados } from '../ajustes';
import { preparaAutos, tipoMesa } from '../../shared/mesa';
import { misAgencias } from '../alcance';
import { exigir, requiereSesion } from '../auth';
import { avisar, personalDe } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, entero, error, nuevoId, texto } from '../util';
import { aCarro, buscarCarro, empezarPreparacion, etiqueta, evento } from './carros';

const iso = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();

/** Agencias que la persona puede consultar aquí; con `pedida`, solo esa. */
async function alcance(db: D1Database, u: UsuarioSesion, pedida?: string | null): Promise<string[]> {
  const mias = await misAgencias(db, u);
  if (!pedida) return mias;
  if (!mias.includes(pedida)) error(403, 'Solo puedes ver lo de tus agencias.');
  return [pedida];
}

// ---------------------------------------------------------------------------
// Caseta

export const caseta = new Hono<App>();
caseta.use('*', requiereSesion);
caseta.use('*', async (c, next) => {
  exigir(c, 'caseta.revisar');
  await next();
});

/** El lugar de la caseta: una agencia o bodega donde trabaja la persona. */
async function lugarCaseta(db: D1Database, u: UsuarioSesion, id: string | null | undefined) {
  if (!id) error(400, 'Elige en qué agencia está la caseta');
  await alcance(db, u, id);
  const a = await db.prepare("SELECT id, name FROM agencies WHERE id = ? AND active = 1 AND kind IN ('agencia', 'bodega')").bind(id).first<{ id: string; name: string }>();
  if (!a) error(400, 'La agencia elegida no existe o está desactivada');
  return a;
}

caseta.get('/', async (c) => {
  const db = c.env.DB;
  const lugar = await lugarCaseta(db, c.var.user, c.req.query('agencia'));
  const [revisados, porSalir] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT g.id, g.car_id, g.authorized, g.reason, g.outcome, g.notes, g.taken_by, (g.signature IS NOT NULL) AS firmado, g.created_at, u.name AS user_name,
                c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.color, c.plates
           FROM gate_checks g JOIN cars c ON c.id = g.car_id LEFT JOIN users u ON u.id = g.user_id
          WHERE g.agency_id = ? AND g.created_at >= ? ORDER BY g.created_at DESC LIMIT 100`,
      )
      .bind(lugar.id, iso(7)),
    // Con registro para salir y que la caseta todavía no ve pasar
    db
      .prepare(
        `SELECT x.* FROM (
           SELECT c.id AS car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.color, c.plates,
                  COALESCE(m.started_at, p.out_at) AS desde, ta.name AS destino, COALESCE(du.name, m.driver_name, s.name) AS quien
             FROM cars c
             LEFT JOIN movements m ON m.id = c.transit_id
             LEFT JOIN agencies ta ON ta.id = m.to_agency_id
             LEFT JOIN users du ON du.id = m.driver_id
             LEFT JOIN appointments p ON p.car_id = c.id AND p.status = 'en_prueba'
             LEFT JOIN users s ON s.id = p.seller_id
            WHERE c.agency_id = ? AND c.deleted_at IS NULL AND (c.transit_id IS NOT NULL OR p.id IS NOT NULL)) x
          WHERE NOT EXISTS (SELECT 1 FROM gate_checks g WHERE g.car_id = x.car_id AND g.outcome = 'salio' AND g.created_at >= x.desde)
          ORDER BY x.desde`,
      )
      .bind(lugar.id),
  ]);
  return c.json({ lugar, revisados: revisados.results.map((r) => ({ ...r, authorized: !!r.authorized, firmado: !!r.firmado })), por_salir: porSalir.results });
});

const datosPaso = (f: Awaited<ReturnType<typeof buscarCarro>>) => {
  const x = aCarro(f);
  return { agency_id: x.agency_id, agency_name: x.agency_name, delivered_at: x.delivered_at, transito: x.transito, prueba: x.prueba };
};

caseta.get('/auto/:id', async (c) => {
  const lugar = await lugarCaseta(c.env.DB, c.var.user, c.req.query('agencia'));
  const f = await buscarCarro(c.env.DB, c.req.param('id'));
  return c.json({
    ...decidirPaso(datosPaso(f), lugar.id),
    lleva: f.t_id ? f.t_driver_name : f.p_id ? f.p_seller_name : null,
    auto: { id: f.id, label: etiqueta(f), version: f.version, color: f.color, plates: f.plates, stock_number: f.stock_number, cover_photo_id: f.cover_photo_id },
  });
});

/** La firma de una salida (aparte, para que la lista no pese). */
caseta.get('/firma/:id', async (c) => {
  const f = await c.env.DB.prepare('SELECT agency_id, signature FROM gate_checks WHERE id = ?').bind(c.req.param('id')).first<{ agency_id: string; signature: string | null }>();
  if (!f?.signature) error(404, 'Esa salida no tiene firma');
  await alcance(c.env.DB, c.var.user, f.agency_id);
  return c.json({ firma: f.signature });
});

caseta.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const lugar = await lugarCaseta(db, u, texto(b.agency_id, 40));
  const id = texto(b.car_id, 40);
  if (!id) error(400, 'Falta el auto');
  const f = await buscarCarro(db, id);
  const r = decidirPaso(datosPaso(f), lugar.id);
  const salio = b.outcome === 'salio';
  if (!salio && b.outcome !== 'detenido') error(400, 'Di si el auto salió o se detuvo');
  // Lo que la caseta vio en pantalla ya no es cierto: que lo revise de nuevo
  if (typeof b.vio === 'boolean' && b.vio !== r.autorizado) error(409, `Cambió mientras lo revisabas. ${r.texto}`);
  const notas = texto(b.notes, 300);
  if (salio && !r.autorizado && !notas) error(400, 'Si sale sin registro, escribe quién lo autorizó.');
  // Quien cuida la salida firma cada auto que deja pasar
  const firma = typeof b.firma === 'string' && b.firma ? b.firma : null;
  if (salio && !firma) error(400, 'Falta tu firma para dejarlo salir.');
  if (firma && !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(firma)) error(400, 'La firma no se pudo leer. Bórrala y vuelve a firmar.');
  if (firma && firma.length > 200_000) error(413, 'La firma es demasiado grande. Bórrala y vuelve a firmar.');
  const lleva = texto(b.lleva, 120) ?? (f.t_id ? f.t_driver_name : f.p_id ? f.p_seller_name : null);
  // Dos toques seguidos no cuentan doble
  const doble = await db
    .prepare('SELECT id FROM gate_checks WHERE car_id = ? AND agency_id = ? AND outcome = ? AND created_at >= ? LIMIT 1')
    .bind(id, lugar.id, salio ? 'salio' : 'detenido', new Date(Date.now() - 60_000).toISOString())
    .first();
  if (doble) return c.json({ ok: true, repetido: true });
  await db.batch([
    db
      .prepare('INSERT INTO gate_checks (id, car_id, agency_id, user_id, authorized, reason, outcome, movement_id, notes, taken_by, signature, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(nuevoId(), id, lugar.id, u.id, r.autorizado ? 1 : 0, r.motivo, salio ? 'salio' : 'detenido', r.motivo === 'traslado' ? f.t_id : null, notas, salio ? lleva : null, salio ? firma : null, ahora()),
    evento(
      db, id, u.id, 'caseta',
      r.autorizado && salio
        ? `Firmó su salida de ${lugar.name}${lleva ? `: se lo llevó ${lleva}` : ''}.`
        : salio
          ? `Firmó su salida de ${lugar.name} sin registro. Lo autorizó: ${notas}.${lleva ? ` Se lo llevó ${lleva}.` : ''}`
          : `Lo detuvo en la caseta de ${lugar.name}${r.autorizado ? '' : ' porque no tenía registro'}.${notas ? ` Nota: ${notas}` : ''}`,
    ),
  ]);
  if (!r.autorizado) {
    await avisar(c, [...(await personalDe(db, lugar.id, 'reportes.resolver', { menos: u.id })), f.key_holder_id === u.id ? null : f.key_holder_id], {
      kind: 'caseta',
      title: salio ? `Salió sin registro: ${etiqueta(f)}` : `Se detuvo en caseta: ${etiqueta(f)}`,
      body: `${lugar.name}. ${salio ? `Lo autorizó: ${notas}.` : r.texto}`,
      link: `/carros/${id}`,
    });
  }
  return c.json({ ok: true }, 201);
});

// ---------------------------------------------------------------------------
// Preparación para la venta

export const preparacion = new Hono<App>();
preparacion.use('*', requiereSesion);

const leerPreparacion = async (db: D1Database): Promise<AjustesPreparacion> => {
  const a = await leerAjuste<AjustesPreparacion>(db, 'preparacion', PREPARACION_INICIAL);
  return { dias: { ...PREPARACION_INICIAL.dias, ...a.dias } };
};

preparacion.get('/', async (c) => {
  const db = c.env.DB;
  const agencia = c.req.query('agencia') || null;
  const lugares = tipoMesa(c.var.user) === 'preparacion' ? c.var.user.agencias : agencia ? [agencia] : null;
  const filtro = lugares ? 'AND c.home_agency_id IN (SELECT value FROM json_each(?))' : '';
  const p = lugares ? [JSON.stringify(lugares)] : [];
  const [autos, pasos, listos] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT c.id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.version, c.color, c.stock_number, c.cover_photo_id, c.status,
                a.name AS agency_name, ha.name AS home_agency_name, s.stage, s.entered_at, s.notes, u.name AS entered_by_name,
                (SELECT MIN(x.entered_at) FROM prep_steps x WHERE x.car_id = c.id AND x.entered_at > COALESCE(c.ready_at, '')) AS empezo,
                (SELECT o.promised_on FROM work_orders o WHERE o.car_id = c.id AND o.status = 'abierta' ORDER BY o.promised_on LIMIT 1) AS taller_promete
           FROM prep_steps s JOIN cars c ON c.id = s.car_id AND c.deleted_at IS NULL AND c.delivered_at IS NULL
           LEFT JOIN agencies a ON a.id = c.agency_id LEFT JOIN agencies ha ON ha.id = c.home_agency_id LEFT JOIN users u ON u.id = s.entered_by
          WHERE s.left_at IS NULL ${filtro} ORDER BY s.entered_at`,
      )
      .bind(...p),
    db
      .prepare(
        `SELECT s.stage, COUNT(*) AS n, AVG(julianday(s.left_at) - julianday(s.entered_at)) AS dias
           FROM prep_steps s JOIN cars c ON c.id = s.car_id WHERE s.left_at >= ? ${filtro} GROUP BY s.stage`,
      )
      .bind(iso(90), ...p),
    db
      .prepare(
        `SELECT c.id, c.ready_at, (SELECT SUM(julianday(s.left_at) - julianday(s.entered_at)) FROM prep_steps s WHERE s.car_id = c.id) AS dias
           FROM cars c WHERE c.ready_at >= ? AND c.deleted_at IS NULL ${filtro} AND EXISTS (SELECT 1 FROM prep_steps s WHERE s.car_id = c.id)`,
      )
      .bind(iso(90), ...p),
  ]);
  const l = listos.results as { ready_at: string; dias: number }[];
  return c.json({
    ajustes: await leerPreparacion(db),
    puede: preparaAutos(c.var.user),
    puede_ajustar: alcanceTotal(c.var.user),
    autos: autos.results,
    promedios: pasos.results,
    listos_90: l.length,
    listos_7: l.filter((x) => x.ready_at >= iso(7)).length,
    dias_promedio: l.length ? l.reduce((s, x) => s + x.dias, 0) / l.length : null,
  });
});

/** Pasa el auto a otra etapa, lo deja listo o lo manda a preparación por primera vez. */
preparacion.post('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!preparaAutos(u)) error(403, 'La preparación la registra quien mueve o edita autos.');
  const id = c.req.param('id');
  const f = await buscarCarro(db, id);
  if (tipoMesa(u) === 'preparacion' && ![f.agency_id, f.home_agency_id].some((x) => x && u.agencias.includes(x))) error(403, 'Ese auto es de otra agencia.');
  if (f.delivered_at) error(409, 'Este carro ya se entregó a su dueño.');
  const b = await c.req.json<Record<string, unknown>>();
  const a = b.stage;
  const listo = a === 'listo';
  if (!listo && !esEtapa(a)) error(400, 'Elige una etapa');
  const actual = await db.prepare('SELECT id, stage FROM prep_steps WHERE car_id = ? AND left_at IS NULL').bind(id).first<{ id: string; stage: string }>();
  // La pantalla de quien lo registra puede estar atrasada
  if ((b.desde ?? null) !== (actual?.stage ?? null)) {
    error(409, actual ? `Alguien se adelantó: ya está en ${nombreEtapa(actual.stage)}.` : 'Este auto ya salió de preparación.');
  }
  if (actual && actual.stage === a) error(400, 'Ya está en esa etapa.');
  if (!actual && listo) error(409, 'Este auto no está en preparación.');
  const t = ahora();
  const notas = texto(b.notes, 300);
  try {
    await db.batch([
      ...(actual ? [db.prepare('UPDATE prep_steps SET left_at = ?, left_by = ?, notes = COALESCE(?, notes) WHERE id = ? AND left_at IS NULL').bind(t, u.id, notas, actual.id)] : []),
      ...(listo ? [db.prepare('UPDATE cars SET ready_at = ?, updated_at = ? WHERE id = ?').bind(t, t, id)] : [empezarPreparacion(db, id, u.id, t, a as string)]),
      evento(db, id, u.id, 'preparacion', `${listo ? 'Quedó listo para venderse' : actual ? `Preparación: ${nombreEtapa(actual.stage)} → ${nombreEtapa(a as string)}` : `Empezó su preparación en ${nombreEtapa(a as string)}`}.${notas ? ` Nota: ${notas}` : ''}`),
    ]);
  } catch (e) {
    if (/UNIQUE/i.test(String((e as Error)?.message ?? e))) error(409, 'Alguien se adelantó y ya lo cambió de etapa.');
    throw e;
  }
  if (listo) {
    await avisar(c, await personalDe(db, f.home_agency_id, 'carros.vender', { menos: u.id }), {
      kind: 'preparacion', title: `Listo para venderse: ${etiqueta(f)}`, body: `Ya terminó su preparación. Está en ${f.agency_name ?? 'el patio'}.`, link: `/carros/${id}`,
    });
  }
  return c.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Rotación

export const rotacion = new Hono<App>();
rotacion.use('*', requiereSesion);

rotacion.get('/', async (c) => {
  exigir(c, 'costos.ver');
  const db = c.env.DB;
  const u = c.var.user;
  // Costos: solo de sus agencias (o todas, si administra todo el grupo), igual que en la ficha
  const mias = alcanceTotal(u) ? await misAgencias(db, u) : u.agencias;
  const pedida = c.req.query('agencia');
  const linea = esLinea(u.area) ? u.area : esLinea(c.req.query('linea')) ? c.req.query('linea')! : null;
  const a = await leerAjuste<AjustesRotacion>(db, 'rotacion', ROTACION_INICIAL);
  const { results } = await db
    .prepare(
      `SELECT c.id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.version, c.color, c.condition, c.status, c.stock_number, c.cover_photo_id,
              ha.name AS agency_name, c.price, c.cost, c.created_at, c.ready_at,
              (SELECT SUM(g.amount) FROM expenses g WHERE g.car_id = c.id) AS gastos,
              (SELECT s.stage FROM prep_steps s WHERE s.car_id = c.id AND s.left_at IS NULL) AS etapa
         FROM cars c LEFT JOIN agencies ha ON ha.id = c.home_agency_id
        WHERE c.deleted_at IS NULL AND c.status != 'vendido' AND c.home_agency_id IN (SELECT value FROM json_each(?)) ${linea ? 'AND c.condition = ?' : ''}
        ORDER BY c.created_at LIMIT 2000`,
    )
    .bind(JSON.stringify(pedida ? mias.filter((x) => x === pedida) : mias), ...(linea ? [linea] : []))
    .all<{ created_at: string; condition: string; price: number | null; cost: number | null; gastos: number | null }>();
  const ya = Date.now();
  return c.json({
    ajustes: a,
    puede_ajustar: alcanceTotal(u),
    autos: results.map((x) => {
      const dias = diasDesdeAlta(x.created_at, ya);
      const parado = costoParado(x.cost, dias, x.condition === 'nuevo', a);
      return {
        ...x, gastos: x.gastos ?? 0, dias, rango: rangoDe(dias).clave, por_dia: parado.dia, acumulado: parado.acumulado,
        margen: x.price !== null && x.cost !== null ? x.price - x.cost - (x.gastos ?? 0) - parado.acumulado : null,
      };
    }),
  });
});

// ---------------------------------------------------------------------------
// Resultados

export const resultados = new Hono<App>();
resultados.use('*', requiereSesion);
const VALOR_INICIAL: { busquedas_dia: number | null; costo_hora: number | null } = { busquedas_dia: null, costo_hora: null };

resultados.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!administraPersonal(u)) error(403, 'Los resultados los ven los gerentes y Dirección.');
  const ids = JSON.stringify(await alcance(db, u, c.req.query('agencia')));
  const EN = 'IN (SELECT value FROM json_each(?))';
  const GENTE = `SELECT ua.user_id FROM user_agencies ua JOIN users us ON us.id = ua.user_id AND us.status = 'activo' WHERE ua.agency_id ${EN}`;
  const SEMANA = (col: string) => `CAST((julianday('now') - julianday(${col})) / 7 AS INTEGER)`;
  const [personas, activos, porSemana, salidas, casetaSemana, conteos, tiempos, llegadas, llaves, valor] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT u.id, u.name, u.role, (SELECT COUNT(*) FROM car_events e WHERE e.user_id = u.id AND e.created_at >= ?) AS registros,
                (SELECT MAX(e.created_at) FROM car_events e WHERE e.user_id = u.id) AS ultimo
           FROM users u WHERE u.id IN (${GENTE}) ORDER BY registros DESC, u.name`,
      )
      .bind(iso(7), ids),
    db.prepare(`SELECT ${SEMANA('e.created_at')} AS semana, COUNT(DISTINCT e.user_id) AS n FROM car_events e WHERE e.created_at >= ? AND e.user_id IN (${GENTE}) GROUP BY 1`).bind(iso(56), ids),
    db
      .prepare(`SELECT ${SEMANA('m.started_at')} AS semana, COUNT(*) AS n FROM movements m WHERE m.started_at >= ? AND m.status != 'cancelado' AND (m.from_agency_id ${EN} OR m.to_agency_id ${EN}) GROUP BY 1`)
      .bind(iso(56), ids, ids),
    db
      .prepare(`SELECT COUNT(*) AS revisados, SUM(authorized) AS con_registro, SUM(outcome = 'salio' AND NOT authorized) AS sin_registro, SUM(outcome = 'detenido') AS detenidos FROM gate_checks WHERE created_at >= ? AND agency_id ${EN}`)
      .bind(iso(30), ids),
    db.prepare(`SELECT ${SEMANA('created_at')} AS semana, COUNT(*) AS n, SUM(authorized) AS con_registro FROM gate_checks WHERE created_at >= ? AND agency_id ${EN} GROUP BY 1`).bind(iso(56), ids),
    db.prepare(`SELECT COUNT(*) AS n, SUM(expected) AS esperados, SUM(found) AS encontrados FROM counts WHERE created_at >= ? AND agency_id ${EN}`).bind(iso(30), ids),
    db.prepare(`SELECT with_app, COUNT(*) AS n, AVG(seconds) AS segundos, SUM(NOT found) AS sin_hallar FROM searches WHERE agency_id ${EN} GROUP BY with_app`).bind(ids),
    db
      .prepare(`SELECT COUNT(*) AS n, AVG((julianday(closed_at) - julianday(started_at)) * 24) AS horas FROM movements WHERE status = 'entregado' AND closed_at >= ? AND to_agency_id ${EN}`)
      .bind(iso(30), ids),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM cars c WHERE c.deleted_at IS NULL AND c.delivered_at IS NULL AND c.transit_id IS NULL AND c.key_holder_id IS NOT NULL AND c.key_at <= ? AND c.agency_id ${EN}
            AND NOT EXISTS (SELECT 1 FROM appointments p WHERE p.car_id = c.id AND p.status = 'en_prueba')`,
      )
      .bind(iso(HORAS_LLAVES / 24), ids),
    db.prepare("SELECT value FROM settings WHERE key = 'valor'"),
  ]);
  const semana = (filas: Record<string, unknown>[], i: number) => filas.find((x) => Number(x.semana) === i);
  const t = (con: number) => tiempos.results.find((x) => Number(x.with_app) === con) ?? null;
  let v = VALOR_INICIAL;
  try {
    v = { ...VALOR_INICIAL, ...JSON.parse(String(valor.results[0]?.value ?? '{}')) };
  } catch {
    /* se queda sin anotar */
  }
  return c.json({
    personas: personas.results,
    semanas: Array.from({ length: 8 }, (_, k) => 7 - k).map((i) => ({
      hace: i,
      personas: Number(semana(activos.results, i)?.n ?? 0),
      traslados: Number(semana(porSemana.results, i)?.n ?? 0),
      revisados: Number(semana(casetaSemana.results, i)?.n ?? 0),
      con_registro: Number(semana(casetaSemana.results, i)?.con_registro ?? 0),
    })),
    caseta: salidas.results[0],
    conteos: conteos.results[0],
    sin_app: t(0),
    con_app: t(1),
    llegadas: llegadas.results[0],
    llaves_afuera: Number(llaves.results[0]?.n ?? 0),
    valor: v,
    puede_ajustar: alcanceTotal(u),
  });
});

/** Cuánto tardó alguien en encontrar un auto (cronómetro o anotado a mano). */
export const busquedas = new Hono<App>();
busquedas.use('*', requiereSesion);
busquedas.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const agencia = texto(b.agency_id, 40) ?? u.agency_id;
  if (!agencia) error(400, 'Elige la agencia');
  await alcance(db, u, agencia);
  const seg = entero(b.seconds, 'El tiempo', 1, 6 * 3600);
  if (seg === null) error(400, 'Falta el tiempo');
  if (typeof b.with_app !== 'boolean') error(400, 'Di si se buscó con la app o sin ella');
  await db
    .prepare('INSERT INTO searches (id, agency_id, user_id, with_app, seconds, found, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(nuevoId(), agencia, u.id, b.with_app ? 1 : 0, seg, b.found === false ? 0 : 1, texto(b.notes, 200), ahora())
    .run();
  return c.json({ ok: true }, 201);
});

// ---------------------------------------------------------------------------
// Configuración de la copia (Dirección y gerente general)

export const ajustes = new Hono<App>();
ajustes.use('*', requiereSesion);
ajustes.use('*', async (c, next) => {
  if (!alcanceTotal(c.var.user)) error(403, 'La configuración la cambia Dirección o el gerente general.');
  await next();
});

ajustes.get('/', async (c) => {
  const db = c.env.DB;
  return c.json({
    apagados: await modulosApagados(db),
    preparacion: await leerPreparacion(db),
    rotacion: await leerAjuste<AjustesRotacion>(db, 'rotacion', ROTACION_INICIAL),
    valor: await leerAjuste(db, 'valor', VALOR_INICIAL),
    privacidad: await leerAjuste(db, 'privacidad', PRIVACIDAD_INICIAL),
  });
});

const numero = (v: unknown, n: string, min: number, max: number) => {
  const x = typeof v === 'number' ? v : v === null || v === undefined || String(v).trim() === '' ? NaN : Number(String(v).replace(',', '.'));
  if (!Number.isFinite(x) || x < min || x > max) error(400, `${n} debe estar entre ${min} y ${max}`);
  return Math.round(x * 100) / 100;
};

ajustes.put('/:cual', async (c) => {
  const b = await c.req.json<Record<string, unknown>>();
  const cual = c.req.param('cual');
  let valor: object;
  if (cual === 'modulos') {
    if (!Array.isArray(b.ocultos)) error(400, 'Faltan los módulos');
    valor = { ocultos: MODULOS.map((m) => m.clave).filter((k) => (b.ocultos as unknown[]).filter(esModulo).includes(k)) };
  } else if (cual === 'preparacion') {
    const d = (b.dias ?? {}) as Record<string, unknown>;
    valor = { dias: Object.fromEntries(ETAPAS.map((e) => [e.clave, numero(d[e.clave], e.nombre, 0.5, 30)])) };
  } else if (cual === 'rotacion') {
    valor = { tasa: numero(b.tasa, 'La tasa anual', 0, 60), fijo: numero(b.fijo, 'El gasto fijo al día', 0, 5000), gracia: Math.round(numero(b.gracia, 'Los días sin intereses', 0, 365)) };
  } else if (cual === 'valor') {
    valor = { busquedas_dia: numero(b.busquedas_dia, 'Las búsquedas al día', 1, 1000), costo_hora: numero(b.costo_hora, 'El costo por hora', 1, 5000) };
  } else if (cual === 'privacidad') {
    const pide = (v: unknown, n: string) => texto(v, 200) ?? error(400, `Escribe ${n}`);
    valor = { responsable: pide(b.responsable, 'el nombre de la empresa'), domicilio: pide(b.domicilio, 'el domicilio'), contacto: pide(b.contacto, 'el correo o teléfono para solicitudes') };
  } else {
    error(404, 'No existe ese ajuste');
  }
  await guardarAjuste(c.env.DB, cual, valor, c.var.user.id).run();
  return c.json({ ok: true });
});
