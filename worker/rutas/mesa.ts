// El panel de trabajo de cada puesto, en una sola consulta: el asesor ve lo suyo; el valuador, lo que falta valuar; patio, lo que hay
// que mover; y cada gerente, a su equipo y las ventas de su línea y sus agencias.
import { Hono } from 'hono';
import type { Prospecto } from '../../shared/clientes';
import type { AutoMesa, AutoVendido, MesaAvaluos, MesaGerencia, MesaPatio, MesaPreparacion, MesaTaller, MesaVentas, MesVenta, PasoMesa, PersonaMesa } from '../../shared/mesa';
import { tipoMesa } from '../../shared/mesa';
import { ENTREGA } from '../../shared/operacion';
import { administraPersonal, alcanceTotal, esLinea, esRol, motivoNoAdministrar, nombreLinea, nombreRol } from '../../shared/roles';
import type { Cita } from '../../shared/tipos';
import { PREPARACION_INICIAL, type AjustesPreparacion } from '../../shared/control';
import { leerAjuste, modulosApagados } from '../ajustes';
import { aCargo, inicioDia, misAgencias } from '../alcance';
import { requiereSesion } from '../auth';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, entero, error, hoyMexico, nuevoId } from '../util';
import { aAvaluo, SELECT as SELECT_AVALUO, type FilaAvaluo } from './avaluos';
import { SELECT_CITA } from './citas';
import { DE_LINEA, SELECT as SELECT_CLIENTE } from './prospectos';
import { aOrden, SELECT_ORDEN } from './taller';

export const mesa = new Hono<App>();
mesa.use('*', requiereSesion);

/** Días en la agencia a partir de los cuales un auto aparece en «Los que más tardan» */
const DIAS_LENTO = 45;
const AUTO = `c.id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.color, c.plates, c.cover_photo_id AS cover`;
const EN = 'IN (SELECT value FROM json_each(?))';
const MES = "substr(datetime(c.sold_at, '-6 hours'), 1, 7)";

/** Los últimos seis meses, del más viejo al actual (AAAA-MM). */
function ultimosMeses(hoy: string): string[] {
  const [a, m] = hoy.split('-').map(Number);
  return [5, 4, 3, 2, 1, 0].map((n) => new Date(Date.UTC(a, m - 1 - n, 1)).toISOString().slice(0, 7));
}
const completar = (meses: string[], filas: Record<string, unknown>[]): MesVenta[] =>
  meses.map((mes) => {
    const f = filas.find((x) => x.mes === mes);
    return { mes, n: Number(f?.n ?? 0), monto: Number(f?.monto ?? 0) };
  });

/** Autos en preparación de unas agencias, con los que ya se pasaron de tiempo. */
async function enPreparacion(db: D1Database, mias: string, linea: string | null, limite = 30): Promise<(PasoMesa & { spot: string | null })[]> {
  const dias = { ...PREPARACION_INICIAL.dias, ...(await leerAjuste<AjustesPreparacion>(db, 'preparacion', PREPARACION_INICIAL)).dias };
  const { results } = await db
    .prepare(
      `SELECT ${AUTO}, a.name AS agency_name, s.notes AS nota, s.entered_at AS cuando, s.stage, c.spot FROM prep_steps s
         JOIN cars c ON c.id = s.car_id AND c.deleted_at IS NULL AND c.delivered_at IS NULL LEFT JOIN agencies a ON a.id = c.agency_id
        WHERE s.left_at IS NULL AND c.home_agency_id ${EN} ${linea ? 'AND c.condition = ?' : ''} ORDER BY s.entered_at LIMIT ${limite}`,
    )
    .bind(mias, ...(linea ? [linea] : []))
    .all<AutoMesa & { stage: string; spot: string | null }>();
  return results.map((p) => {
    const d = (Date.now() - Date.parse(p.cuando!)) / 86_400_000;
    return { ...p, dias: Math.floor(d), tarde: d > (dias[p.stage] ?? 99) };
  });
}

async function deVentas(db: D1Database, u: UsuarioSesion, usa: (m: string) => boolean): Promise<MesaVentas> {
  const hoy = hoyMexico();
  const meses = ultimosMeses(hoy);
  const nada = db.prepare('SELECT 1 WHERE 0');
  const [ventas, meta, clientes, citas, apartados, entregas, cotizaciones, avaluos] = await db.batch<Record<string, unknown>>([
    db
      .prepare(`SELECT ${MES} AS mes, COUNT(*) AS n, SUM(c.sold_price) AS monto FROM cars c WHERE c.sold_by = ? AND c.status = 'vendido' AND c.deleted_at IS NULL AND c.sold_at >= ? GROUP BY 1`)
      .bind(u.id, inicioDia(`${meses[0]}-01`)),
    db.prepare('SELECT sales_goal FROM users WHERE id = ?').bind(u.id),
    usa('prospectos') ? db.prepare(`${SELECT_CLIENTE} WHERE l.seller_id = ? AND l.closed_at IS NULL ORDER BY COALESCE(l.next_on, '9999'), l.updated_at DESC LIMIT 200`).bind(u.id) : nada,
    usa('citas')
      ? db
          .prepare(`${SELECT_CITA} WHERE p.seller_id = ? AND (p.status = 'en_prueba' OR (p.status = 'agendada' AND p.starts_at < ?)) ORDER BY (p.status = 'en_prueba') DESC, p.starts_at LIMIT 12`)
          .bind(u.id, inicioDia(hoy, 3))
      : nada,
    db
      .prepare(
        `SELECT ${AUTO}, a.name AS agency_name, c.reserved_for AS nota, c.reserved_until AS cuando FROM cars c LEFT JOIN agencies a ON a.id = c.agency_id
          WHERE c.reserved_by = ? AND c.status = 'apartado' AND c.deleted_at IS NULL ORDER BY COALESCE(c.reserved_until, '9999') LIMIT 20`,
      )
      .bind(u.id),
    db
      .prepare(
        `SELECT ${AUTO}, a.name AS agency_name, c.reserved_for AS nota, d.scheduled_on AS cuando, d.items FROM cars c LEFT JOIN deliveries d ON d.car_id = c.id LEFT JOIN agencies a ON a.id = c.agency_id
          WHERE c.sold_by = ? AND c.status = 'vendido' AND c.delivered_at IS NULL AND c.deleted_at IS NULL ORDER BY COALESCE(d.scheduled_on, '9999') LIMIT 20`,
      )
      .bind(u.id),
    usa('cotizaciones')
      ? db
          .prepare(
            `SELECT q.id, q.client_name, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS car_label, q.price, q.months, q.monthly, q.valid_until
               FROM quotes q JOIN cars c ON c.id = q.car_id WHERE q.created_by = ? AND q.valid_until >= ? AND c.status != 'vendido' ORDER BY q.valid_until LIMIT 8`,
          )
          .bind(u.id, hoy)
      : nada,
    usa('avaluos') ? db.prepare(`${SELECT_AVALUO} WHERE v.created_by = ? AND v.status IN ('revision', 'ofrecido') ORDER BY v.updated_at DESC LIMIT 8`).bind(u.id) : nada,
  ]);
  const porMes = completar(meses, ventas.results);
  return {
    tipo: 'ventas',
    ventas: { mes: porMes[5].n, meta: (meta.results[0]?.sales_goal as number | null) ?? null, meses: porMes },
    clientes: usa('prospectos') ? (clientes.results as unknown as Prospecto[]) : null,
    citas: usa('citas') ? (citas.results as unknown as Cita[]) : null,
    apartados: apartados.results as unknown as AutoMesa[],
    entregas: (entregas.results as unknown as (AutoMesa & { items: string | null })[]).map(({ items, ...e }) => {
      let hechos: Record<string, unknown> = {};
      try {
        hechos = JSON.parse(items ?? '{}') as Record<string, unknown>;
      } catch {
        /* sin puntos */
      }
      return { ...e, listos: ENTREGA.filter((x) => hechos[x.clave]).length, de: ENTREGA.length };
    }),
    cotizaciones: usa('cotizaciones') ? (cotizaciones.results as unknown as MesaVentas['cotizaciones']) : null,
    avaluos: usa('avaluos') ? (avaluos.results as unknown as FilaAvaluo[]).map(aAvaluo) : null,
  };
}

async function deAvaluos(db: D1Database, u: UsuarioSesion, usa: (m: string) => boolean): Promise<MesaAvaluos> {
  const mias = JSON.stringify(await misAgencias(db, u));
  const linea = esLinea(u.area) ? u.area : null;
  const mes = inicioDia(`${hoyMexico().slice(0, 7)}-01`);
  const nada = db.prepare('SELECT 1 WHERE 0');
  const [cola, cuenta, taller] = await db.batch<Record<string, unknown>>([
    // La cola es de los seminuevos que entran: a un valuador solo de nuevos no le toca
    usa('avaluos') && linea !== 'nuevo' ? db.prepare(`${SELECT_AVALUO} WHERE v.status IN ('revision', 'ofrecido') AND v.agency_id ${EN} ORDER BY (v.status = 'revision') DESC, v.created_at LIMIT 30`).bind(mias) : nada,
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM appraisals WHERE offered_by = ?1 AND offered_at >= ?2) AS ofrecidos,
                (SELECT COUNT(*) FROM appraisals WHERE offered_by = ?1 AND status = 'aceptado' AND closed_at >= ?2) AS aceptados,
                (SELECT COUNT(*) FROM cars WHERE created_by = ?1 AND deleted_at IS NULL AND created_at >= ?2) AS altas`,
      )
      .bind(u.id, mes),
    usa('taller')
      ? db
          .prepare(
            `SELECT ${AUTO}, COALESCE(t.name, o.shop_name) AS agency_name, o.work AS nota, o.promised_on AS cuando FROM work_orders o JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL
               LEFT JOIN agencies t ON t.id = o.agency_id WHERE o.status = 'abierta' AND c.home_agency_id ${EN} ${linea ? 'AND c.condition = ?' : ''} ORDER BY o.promised_on LIMIT 12`,
          )
          .bind(mias, ...(linea ? [linea] : []))
      : nada,
  ]);
  const n = cuenta.results[0] as Record<string, number>;
  return {
    tipo: 'avaluos',
    cola: usa('avaluos') ? (cola.results as unknown as FilaAvaluo[]).map(aAvaluo) : null,
    mes: { ofrecidos: n.ofrecidos, aceptados: n.aceptados, altas: n.altas },
    preparacion: usa('preparacion') ? await enPreparacion(db, mias, linea) : null,
    taller: usa('taller') ? (taller.results as unknown as AutoMesa[]) : null,
  };
}

async function dePatio(db: D1Database, u: UsuarioSesion, usa: (m: string) => boolean): Promise<MesaPatio> {
  const mias = JSON.stringify(await misAgencias(db, u));
  const nada = db.prepare('SELECT 1 WHERE 0');
  const traslado = (donde: string) =>
    `SELECT ${AUTO}, ta.name AS agency_name, COALESCE(d.name, m.driver_name) AS nota, m.started_at AS cuando FROM movements m JOIN cars c ON c.id = m.car_id AND c.deleted_at IS NULL
       JOIN agencies ta ON ta.id = m.to_agency_id LEFT JOIN users d ON d.id = m.driver_id WHERE m.status = 'transito' AND ${donde} ORDER BY m.started_at LIMIT 20`;
  const [llevo, llegan, mandar, llaves, conteo] = await db.batch<Record<string, unknown>>([
    db.prepare(traslado('m.driver_id = ?')).bind(u.id),
    db.prepare(traslado(`m.to_agency_id ${EN} AND (m.driver_id IS NULL OR m.driver_id != ?)`)).bind(mias, u.id),
    usa('solicitudes')
      ? db
          .prepare(
            `SELECT ${AUTO}, ta.name AS agency_name, s.notes AS nota, s.needed_on AS cuando FROM car_requests s JOIN cars c ON c.id = s.car_id AND c.deleted_at IS NULL JOIN agencies ta ON ta.id = s.to_agency_id
              WHERE s.status = 'aceptada' AND s.from_agency_id ${EN} ORDER BY COALESCE(s.needed_on, '9999') LIMIT 20`,
          )
          .bind(mias)
      : nada,
    db
      .prepare(
        `SELECT ${AUTO}, a.name AS agency_name, k.name AS nota, c.key_at AS cuando FROM cars c JOIN users k ON k.id = c.key_holder_id LEFT JOIN agencies a ON a.id = c.agency_id
          WHERE c.deleted_at IS NULL AND c.transit_id IS NULL AND c.delivered_at IS NULL AND c.agency_id ${EN} ORDER BY c.key_at LIMIT 20`,
      )
      .bind(mias),
    db.prepare(`SELECT created_at AS cuando, missing AS faltaron FROM counts WHERE agency_id ${EN} ORDER BY created_at DESC LIMIT 1`).bind(mias),
  ]);
  const a = (r: { results: Record<string, unknown>[] }) => r.results as unknown as AutoMesa[];
  return {
    tipo: 'patio',
    llevo: a(llevo),
    llegan: a(llegan),
    mandar: usa('solicitudes') ? a(mandar) : null,
    llaves: a(llaves),
    preparacion: usa('preparacion') ? await enPreparacion(db, mias, null) : null,
    conteo: (conteo.results[0] as unknown as MesaPatio['conteo']) ?? null,
  };
}

/** Lavado y preparación: lo de su agencia, por etapa. */
async function dePreparacion(db: D1Database, u: UsuarioSesion): Promise<MesaPreparacion> {
  const mias = JSON.stringify(u.agencias);
  const linea = esLinea(u.area) ? u.area : null;
  const listos = await db
    .prepare(`SELECT COUNT(*) AS n FROM cars c WHERE c.ready_at >= ? AND c.deleted_at IS NULL AND c.home_agency_id ${EN}`)
    .bind(new Date(Date.now() - 7 * 86_400_000).toISOString(), mias)
    .first<{ n: number }>();
  return { tipo: 'preparacion', autos: await enPreparacion(db, mias, linea, 200), listos_7: listos?.n ?? 0 };
}

/** Taller: sus órdenes abiertas y lo que le va llegando. */
async function deTaller(db: D1Database, u: UsuarioSesion): Promise<MesaTaller> {
  const mias = JSON.stringify(u.agencias);
  const [ordenes, llegan, hechas] = await db.batch<Record<string, unknown>>([
    db.prepare(`${SELECT_ORDEN} WHERE o.status = 'abierta' AND o.agency_id ${EN} ORDER BY (o.promised_on IS NULL), o.promised_on, o.created_at LIMIT 200`).bind(mias),
    db
      .prepare(
        `SELECT ${AUTO}, fa.name AS agency_name, COALESCE(d.name, m.driver_name) AS nota, m.started_at AS cuando FROM movements m JOIN cars c ON c.id = m.car_id AND c.deleted_at IS NULL
           LEFT JOIN agencies fa ON fa.id = m.from_agency_id LEFT JOIN users d ON d.id = m.driver_id
          WHERE m.status = 'transito' AND m.to_agency_id ${EN} AND NOT EXISTS (SELECT 1 FROM work_orders o WHERE o.car_id = c.id AND o.status = 'abierta' AND o.agency_id = m.to_agency_id) ORDER BY m.started_at LIMIT 50`,
      )
      .bind(mias),
    db.prepare(`SELECT COUNT(*) AS n FROM work_orders o WHERE o.status = 'terminada' AND o.closed_at >= ? AND o.agency_id ${EN}`).bind(new Date(Date.now() - 30 * 86_400_000).toISOString(), mias),
  ]);
  return { tipo: 'taller', ordenes: ordenes.results.map((o) => aOrden(o, u)), llegan: llegan.results as unknown as AutoMesa[], terminadas_30: Number(hechas.results[0]?.n ?? 0) };
}

async function deGerencia(db: D1Database, u: UsuarioSesion, usa: (m: string) => boolean): Promise<MesaGerencia> {
  const hoy = hoyMexico();
  const meses = ultimosMeses(hoy);
  const mes = inicioDia(`${meses[5]}-01`);
  const todas = alcanceTotal(u);
  const linea = esLinea(u.area) ? u.area : null;
  const mias = JSON.stringify(await aCargo(db, u));
  const ve = u.permissions.includes('ventas.reporte') && usa('ventas');
  const fl = linea ? ' AND c.condition = ?' : '';
  const pl = linea ? [linea] : [];
  const flCliente = linea ? ` AND ${DE_LINEA}` : '';
  const plCliente = linea ? [linea, linea] : [];
  const nada = db.prepare('SELECT 1 WHERE 0');
  const LEADS = 'leads l LEFT JOIN cars k ON k.id = l.car_id';
  const VENDIDO = `c.status = 'vendido' AND c.deleted_at IS NULL AND c.home_agency_id ${EN}${fl}`;
  const VENTA = `c.id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS label, c.condition, ha.name AS agency_name, vu.id AS seller_id, vu.name AS seller_name, vu.area AS seller_area, c.sold_at`;
  const DE_VENTA = 'cars c JOIN users vu ON vu.id = c.sold_by LEFT JOIN agencies ha ON ha.id = c.home_agency_id';
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [lugares, porMes, vendidosMes, cruzadas, gente, clientes, apartadosPersona, cifras, hechos, porAgencia, inventario, prepa, enTaller, sinRegistro] = await db.batch<Record<string, unknown>>([
    db.prepare(`SELECT id, name FROM agencies WHERE active = 1 AND id ${EN} ORDER BY (kind = 'bodega'), name`).bind(mias),
    ve ? db.prepare(`SELECT ${MES} AS mes, COUNT(*) AS n, SUM(c.sold_price) AS monto FROM cars c WHERE ${VENDIDO} AND c.sold_at >= ? GROUP BY 1`).bind(mias, ...pl, inicioDia(`${meses[0]}-01`)) : nada,
    ve ? db.prepare(`SELECT ${VENTA} FROM ${DE_VENTA} WHERE ${VENDIDO} AND c.sold_at >= ? ORDER BY c.sold_at DESC LIMIT 2000`).bind(mias, ...pl, mes) : nada,
    // Ventas fuera de línea: de sus autos, por gente de la otra; y las de su gente, de autos de la otra
    ve
      ? db
          .prepare(
            `SELECT ${VENTA} FROM ${DE_VENTA} WHERE c.status = 'vendido' AND c.deleted_at IS NULL AND c.sold_at >= ? AND vu.area IS NOT NULL AND vu.area != c.condition
                AND ((c.home_agency_id ${EN}${fl}) OR (vu.id IN (SELECT x.user_id FROM user_agencies x WHERE x.agency_id ${EN})${linea ? ' AND vu.area = ?' : ''}))
              ORDER BY c.sold_at DESC LIMIT 200`,
          )
          .bind(mes, mias, ...pl, mias, ...pl)
      : nada,
    // Un gerente de línea supervisa a los de su línea y a quien trabaja en las dos
    db
      .prepare(
        `SELECT us.id, us.name, us.role, us.area, us.status, us.sales_goal, a.name AS agency_name, us.agency_id,
                (SELECT GROUP_CONCAT(x.agency_id) FROM user_agencies x WHERE x.user_id = us.id) AS agencias
           FROM users us LEFT JOIN agencies a ON a.id = us.agency_id
          WHERE us.status = 'activo' AND us.id != ? ${todas ? "AND us.role != 'director'" : `AND EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = us.id AND x.agency_id ${EN})`}
            ${linea ? 'AND (us.area = ? OR (us.area IS NULL AND us.role IN (\'vendedor\', \'valuador\')))' : ''} ORDER BY us.name LIMIT 300`,
      )
      .bind(u.id, ...(todas ? [] : [mias]), ...pl),
    usa('prospectos') ? db.prepare(`SELECT l.seller_id AS id, COUNT(*) AS n, SUM(l.next_on < ?) AS tarde FROM ${LEADS} WHERE l.closed_at IS NULL AND l.agency_id ${EN}${flCliente} GROUP BY 1`).bind(hoy, mias, ...plCliente) : nada,
    db.prepare(`SELECT c.reserved_by AS id, COUNT(*) AS n FROM cars c WHERE c.status = 'apartado' AND c.deleted_at IS NULL AND c.home_agency_id ${EN}${fl} GROUP BY 1`).bind(mias, ...pl),
    db
      .prepare(
        `SELECT SUM(c.status != 'vendido') AS inventario, SUM(c.status = 'apartado') AS apartados, SUM(c.status = 'vendido' AND c.delivered_at IS NULL) AS por_entregar,
                SUM(c.status != 'vendido' AND c.created_at <= ?) AS lentos,
                ${usa('avaluos') && linea !== 'nuevo' ? `(SELECT COUNT(*) FROM appraisals v WHERE v.status = 'revision' AND v.agency_id ${EN})` : '0'} AS por_valuar,
                ${usa('caseta') ? `(SELECT COUNT(*) FROM gate_checks g JOIN cars c ON c.id = g.car_id WHERE g.outcome = 'salio' AND NOT g.authorized AND g.created_at >= ? AND g.agency_id ${EN}${fl})` : '0'} AS sin_registro
           FROM cars c WHERE c.deleted_at IS NULL AND c.home_agency_id ${EN}${fl}`,
      )
      .bind(
        new Date(Date.now() - DIAS_LENTO * 86_400_000).toISOString(),
        ...(usa('avaluos') && linea !== 'nuevo' ? [mias] : []),
        ...(usa('caseta') ? [new Date(Date.now() - 7 * 86_400_000).toISOString(), mias, ...pl] : []),
        mias, ...pl,
      ),
    // Lo que hizo cada quien en 30 días, para los puestos que no venden
    db
      .prepare(
        `SELECT us.id,
                (SELECT COUNT(*) FROM appraisals v WHERE v.offered_by = us.id AND v.offered_at >= ?1) AS avaluos,
                (SELECT COUNT(*) FROM movements m WHERE m.started_at >= ?1 AND (m.driver_id = us.id OR m.started_by = us.id OR m.closed_by = us.id)) AS traslados,
                (SELECT COUNT(*) FROM gate_checks g WHERE g.user_id = us.id AND g.created_at >= ?1) AS salidas,
                (SELECT MAX(e.created_at) FROM car_events e WHERE e.user_id = us.id AND e.created_at >= ?1) AS ultima
           FROM users us WHERE us.status = 'activo'`,
      )
      .bind(hace30),
    ve ? db.prepare(`SELECT c.home_agency_id AS id, COUNT(*) AS n, SUM(c.condition = 'nuevo') AS nuevos, SUM(c.sold_price) AS monto FROM cars c WHERE ${VENDIDO} AND c.sold_at >= ? GROUP BY 1`).bind(mias, ...pl, mes) : nada,
    db
      .prepare(`SELECT c.home_agency_id AS id, COUNT(*) AS n, SUM(c.status = 'apartado') AS apartados, SUM(c.created_at <= ?) AS lentos FROM cars c WHERE c.deleted_at IS NULL AND c.status != 'vendido' AND c.home_agency_id ${EN}${fl} GROUP BY 1`)
      .bind(new Date(Date.now() - DIAS_LENTO * 86_400_000).toISOString(), mias, ...pl),
    usa('preparacion') ? db.prepare(`SELECT c.home_agency_id AS id, COUNT(*) AS n FROM prep_steps s JOIN cars c ON c.id = s.car_id AND c.deleted_at IS NULL AND c.delivered_at IS NULL WHERE s.left_at IS NULL AND c.home_agency_id ${EN}${fl} GROUP BY 1`).bind(mias, ...pl) : nada,
    usa('taller') ? db.prepare(`SELECT c.home_agency_id AS id, COUNT(DISTINCT c.id) AS n FROM work_orders o JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL WHERE o.status = 'abierta' AND c.home_agency_id ${EN}${fl} GROUP BY 1`).bind(mias, ...pl) : nada,
    usa('caseta')
      ? db.prepare(`SELECT g.agency_id AS id, COUNT(*) AS n FROM gate_checks g JOIN cars c ON c.id = g.car_id WHERE g.outcome = 'salio' AND NOT g.authorized AND g.created_at >= ? AND g.agency_id ${EN}${fl} GROUP BY 1`).bind(new Date(Date.now() - 7 * 86_400_000).toISOString(), mias, ...pl)
      : nada,
  ]);

  const mapa = (r: { results: Record<string, unknown>[] }) => new Map(r.results.map((f) => [f.id as string, f]));
  const [llama, aparta, hizo, vAgencia, iAgencia, pAgencia, tAgencia, sAgencia] = [clientes, apartadosPersona, hechos, porAgencia, inventario, prepa, enTaller, sinRegistro].map(mapa);
  const suyos = new Map<string, AutoVendido[]>();
  for (const v of vendidosMes.results as unknown as AutoVendido[]) {
    const l = suyos.get(v.seller_id);
    if (l) l.push(v);
    else suyos.set(v.seller_id, [v]);
  }
  const n = (m: Map<string, Record<string, unknown>>, id: string, k = 'n') => Number(m.get(id)?.[k] ?? 0);
  const asesores = gente.results as { id: string; name: string; role: string; area: string | null; status: string; sales_goal: number | null; agency_name: string | null; agency_id: string | null; agencias: string | null }[];
  const equipo = asesores.map((g): PersonaMesa => {
      const role = esRol(g.role) ? g.role : 'vendedor';
      const agencias = [...new Set([...(g.agencias ?? '').split(','), g.agency_id ?? ''])].filter(Boolean);
      return {
        id: g.id, name: g.name, role, puesto: nombreRol(role), area: g.area, agency_name: g.agency_name,
        ventas: ve ? (suyos.get(g.id)?.length ?? 0) : null,
        vendidos: suyos.get(g.id) ?? [],
        meta: ve ? g.sales_goal : null,
        puede_meta: ve && role === 'vendedor' && !motivoNoAdministrar(u, { id: g.id, role, status: g.status, agencias, area: g.area }),
        clientes: n(llama, g.id), atrasados: n(llama, g.id, 'tarde'), apartados: n(aparta, g.id),
        avaluos: n(hizo, g.id, 'avaluos'), traslados: n(hizo, g.id, 'traslados'), salidas: n(hizo, g.id, 'salidas'),
        ultima: (hizo.get(g.id)?.ultima as string | undefined) ?? null,
      };
    });
  const c = cifras.results[0] as Record<string, number | null>;
  const vendidos = completar(meses, porMes.results);
  const agencias = lugares.results as { id: string; name: string }[];
  return {
    tipo: 'gerencia',
    alcance: { todas, linea: linea ? nombreLinea(linea) : null, agencias },
    ventas: ve
      ? {
          mes: vendidos[5].n,
          monto: vendidos[5].monto,
          meta: equipo.reduce((s, p) => s + (p.meta ?? 0), 0),
          // Lo que vendió gente que no es de su equipo (o el propio gerente), para que la suma cuadre
          otros: vendidos[5].n - equipo.reduce((s, p) => s + (p.ventas ?? 0), 0),
          meses: vendidos,
        }
      : null,
    cifras: {
      inventario: c.inventario ?? 0, apartados: c.apartados ?? 0, por_entregar: c.por_entregar ?? 0, lentos: c.lentos ?? 0, por_valuar: c.por_valuar ?? 0, sin_registro: c.sin_registro ?? 0,
    },
    equipo,
    cruzadas: cruzadas.results as unknown as AutoVendido[],
    agencias:
      agencias.length > 1
        ? agencias.map((a) => ({
            ...a,
            ventas: ve ? n(vAgencia, a.id) : null, nuevos: n(vAgencia, a.id, 'nuevos'), seminuevos: n(vAgencia, a.id) - n(vAgencia, a.id, 'nuevos'), monto: n(vAgencia, a.id, 'monto'),
            meta: ve ? asesores.filter((g) => g.agency_id === a.id).reduce((t, g) => t + (g.sales_goal ?? 0), 0) : 0,
            inventario: n(iAgencia, a.id), apartados: n(iAgencia, a.id, 'apartados'), lentos: n(iAgencia, a.id, 'lentos'),
            preparacion: n(pAgencia, a.id), taller: n(tAgencia, a.id), sin_registro: n(sAgencia, a.id),
          }))
        : [],
  };
}

mesa.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const apagados = await modulosApagados(db);
  const usa = (m: string) => !apagados.includes(m);
  switch (tipoMesa(u)) {
    case 'gerencia':
      return c.json(await deGerencia(db, u, usa));
    case 'ventas':
      return c.json(await deVentas(db, u, usa));
    case 'avaluos':
      return c.json(await deAvaluos(db, u, usa));
    case 'patio':
      return c.json(await dePatio(db, u, usa));
    case 'preparacion':
      return c.json(await dePreparacion(db, u));
    case 'taller':
      return c.json(await deTaller(db, u));
    default:
      return c.json({ tipo: 'vigilancia' });
  }
});

/** La meta de ventas de un asesor: la pone quien lo administra. */
mesa.put('/meta/:id', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!administraPersonal(u) || !u.permissions.includes('ventas.reporte')) error(403, 'Las metas las pone un gerente.');
  const p = await db
    .prepare('SELECT id, name, role, status, area, agency_id, sales_goal, (SELECT GROUP_CONCAT(agency_id) FROM user_agencies x WHERE x.user_id = users.id) AS agencias FROM users WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ id: string; name: string; role: string; status: string; area: string | null; agency_id: string | null; sales_goal: number | null; agencias: string | null }>();
  if (!p || p.status !== 'activo') error(404, 'No existe esa persona o su cuenta no está activa');
  const agencias = [...(p.agencias ?? '').split(','), p.agency_id ?? ''].filter(Boolean);
  const motivo = motivoNoAdministrar(u, { ...p, agencias });
  if (motivo) error(403, motivo);
  if (!alcanceTotal(u) && !agencias.some((a) => u.agencias.includes(a))) error(403, 'Esa persona no está en ninguna de tus agencias.');
  const b = await c.req.json<Record<string, unknown>>();
  const meta = entero(b.meta, 'La meta', 0, 500) || null;
  if (meta === p.sales_goal) return c.json({ ok: true, sinCambios: true });
  await db.batch([
    db.prepare('UPDATE users SET sales_goal = ? WHERE id = ?').bind(meta, p.id),
    db.prepare('INSERT INTO user_events (id, user_id, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?)').bind(nuevoId(), p.id, u.id, meta ? `Le puso una meta de ${meta} ${meta === 1 ? 'auto' : 'autos'} al mes.` : 'Le quitó la meta de ventas.', ahora()),
  ]);
  return c.json({ ok: true });
});
