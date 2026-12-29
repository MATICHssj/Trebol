// Panel de administración: lo que necesita un gerente o Dirección para administrar su parte del grupo.
import { Hono } from 'hono';
import { HORAS_DEMORA } from '../../shared/reglas';
import { administraPersonal, alcanceTotal, esLinea, esRol, motivoNoAdministrar, nombreLinea, nombreRol } from '../../shared/roles';
import { requiereSesion } from '../auth';
import type { App } from '../tipos';
import { error, hoyMexico } from '../util';

export const panel = new Hono<App>();
panel.use('/panel', requiereSesion);

const marcas = (n: number) => Array.from({ length: n }, () => '?').join(',');

panel.get('/panel', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  if (!administraPersonal(u) && !u.permissions.includes('agencias.gestionar')) error(403, 'El panel es para gerentes y Dirección.');
  const todas = alcanceTotal(u);
  const linea = esLinea(u.area) ? u.area : null;

  // Lugares a su cargo: todo el grupo (incluidos talleres) o sus agencias
  const { results: lugares } = await db
    .prepare(
      `SELECT a.id, a.name, a.kind, a.active, a.lat,
              (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status != 'vendido') AS carros,
              (SELECT COUNT(*) FROM user_agencies ua JOIN users us ON us.id = ua.user_id WHERE ua.agency_id = a.id AND us.status = 'activo') AS personas,
              (SELECT MAX(k.created_at) FROM counts k WHERE k.agency_id = a.id) AS ultimo_conteo,
              (SELECT COUNT(DISTINCT r.car_id) FROM reports r JOIN cars x ON x.id = r.car_id AND x.deleted_at IS NULL
                WHERE r.status = 'abierto' AND (x.agency_id = a.id OR r.agency_id = a.id)) AS avisos
         FROM agencies a
        ${todas ? '' : `WHERE a.id IN (${marcas(u.agencias.length || 1)})`}
        ORDER BY a.active DESC, CASE a.kind WHEN 'agencia' THEN 0 WHEN 'bodega' THEN 1 WHEN 'taller' THEN 2 ELSE 3 END, a.name`,
    )
    .bind(...(todas ? [] : u.agencias.length ? u.agencias : ['']))
    .all<{ id: string; name: string; kind: string; active: number; lat: number | null; carros: number; personas: number; ultimo_conteo: string | null; avisos: number }>();
  const ids = todas
    ? lugares.filter((a) => a.active && (a.kind === 'agencia' || a.kind === 'bodega')).map((a) => a.id)
    : u.agencias;
  const enAlcance = (col: string) => (ids.length ? `${col} IN (${marcas(ids.length)})` : '0');
  const fl = linea ? ' AND c.condition = ?' : '';
  const pl = linea ? [linea] : [];

  // Personas: las de sus agencias (o todas), con lo que hicieron en los últimos 30 días
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { results: gente } = await db
    .prepare(
      `SELECT us.id, us.name, us.email, us.phone, us.status, us.role, us.area, us.last_login_at, us.agency_id,
              (SELECT GROUP_CONCAT(agency_id) FROM user_agencies x WHERE x.user_id = us.id) AS agencias,
              (SELECT GROUP_CONCAT(ag.name, ', ') FROM user_agencies x JOIN agencies ag ON ag.id = x.agency_id WHERE x.user_id = us.id) AS agencias_nombres
         FROM users us
        WHERE us.status IN ('activo', 'pendiente')
          ${todas ? '' : `AND EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = us.id AND ${enAlcance('x.agency_id')})`}
          ${linea ? 'AND (us.area IS NULL OR us.area = ?)' : ''}
        ORDER BY us.name`,
    )
    .bind(...(todas ? [] : ids), ...pl)
    .all<{
      id: string; name: string; email: string; phone: string | null; status: string; role: string; area: string | null;
      last_login_at: string | null; agency_id: string | null; agencias: string | null; agencias_nombres: string | null;
    }>();
  const [actividad, ventas, conteos] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT user_id, SUM(type = 'creado') AS altas, SUM(type IN ('salida', 'llegada')) AS traslados, SUM(type = 'venta') AS apartados_ventas,
                SUM(type = 'reporte') AS avisos, COUNT(*) AS total, MAX(created_at) AS ultima
           FROM car_events WHERE created_at >= ? GROUP BY user_id`,
      )
      .bind(hace30),
    db
      .prepare(`SELECT c.sold_by AS user_id, COUNT(*) AS ventas FROM cars c WHERE c.deleted_at IS NULL AND c.status = 'vendido' AND c.sold_at >= ? AND ${enAlcance('c.home_agency_id')}${fl} GROUP BY c.sold_by`)
      .bind(hace30, ...ids, ...pl),
    db.prepare(`SELECT user_id, COUNT(*) AS conteos, MAX(created_at) AS ultima FROM counts WHERE created_at >= ? GROUP BY user_id`).bind(hace30),
  ]);
  const porId = <T extends Record<string, unknown>>(filas: T[]) => new Map(filas.map((f) => [String(f.user_id), f]));
  const act = porId(actividad.results);
  const ven = porId(ventas.results);
  const con = porId(conteos.results);
  const equipo = gente.map((g) => {
    const ags = new Set((g.agencias ?? '').split(',').filter(Boolean));
    if (g.agency_id) ags.add(g.agency_id);
    const persona = { id: g.id, role: esRol(g.role) ? g.role : 'vendedor', status: g.status, agencias: [...ags], area: g.area };
    const motivo = motivoNoAdministrar(u, persona);
    const a = act.get(g.id);
    const k = con.get(g.id);
    const ultima = [a?.ultima, k?.ultima].filter(Boolean).sort().pop() as string | undefined;
    return {
      id: g.id,
      name: g.name,
      phone: g.phone,
      status: g.status,
      role: persona.role,
      puesto: nombreRol(persona.role),
      area: g.area,
      agencias: persona.agencias,
      agencias_nombres: g.agencias_nombres,
      a_cargo: !motivo,
      motivo_no: motivo,
      last_login_at: g.last_login_at,
      ultima_actividad: ultima ?? null,
      act: {
        altas: Number(a?.altas ?? 0),
        traslados: Number(a?.traslados ?? 0),
        ventas: Number(ven.get(g.id)?.ventas ?? 0),
        conteos: Number(k?.conteos ?? 0),
        avisos: Number(a?.avisos ?? 0),
      },
    };
  });

  // Cifras de su alcance
  const inicioMes = `${hoyMexico().slice(0, 7)}-01T06:00:00.000Z`;
  const limiteDemora = new Date(Date.now() - HORAS_DEMORA * 3_600_000).toISOString();
  const cif = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM cars c WHERE c.deleted_at IS NULL AND c.status != 'vendido' AND ${enAlcance('c.home_agency_id')}${fl}) AS carros,
         (SELECT COUNT(*) FROM cars c WHERE c.deleted_at IS NULL AND c.status = 'apartado' AND ${enAlcance('c.home_agency_id')}${fl}) AS apartados,
         (SELECT COUNT(*) FROM cars c WHERE c.deleted_at IS NULL AND c.status = 'vendido' AND c.sold_at >= ? AND ${enAlcance('c.home_agency_id')}${fl}) AS vendidos_mes,
         (SELECT COUNT(DISTINCT r.car_id) FROM reports r JOIN cars c ON c.id = r.car_id AND c.deleted_at IS NULL
           WHERE r.status = 'abierto' AND (${enAlcance('c.agency_id')} OR ${enAlcance('c.home_agency_id')})${fl}) AS avisos,
         (SELECT COUNT(*) FROM movements m JOIN cars c ON c.id = m.car_id AND c.deleted_at IS NULL
           WHERE m.status = 'transito' AND m.started_at < ? AND (${enAlcance('m.to_agency_id')} OR ${enAlcance('m.from_agency_id')})${fl}) AS demorados`,
    )
    .bind(...ids, ...pl, ...ids, ...pl, inicioMes, ...ids, ...pl, ...ids, ...ids, ...pl, limiteDemora, ...ids, ...ids, ...pl)
    .first<Record<string, number>>();

  return c.json({
    alcance: {
      todas,
      puesto: nombreRol(u.role),
      linea: linea ? nombreLinea(linea) : null,
      agencias: lugares.filter((a) => ids.includes(a.id)).map((a) => a.name),
    },
    cifras: {
      personas: equipo.filter((e) => e.status === 'activo').length,
      a_cargo: equipo.filter((e) => e.a_cargo && e.status === 'activo').length,
      por_aprobar: equipo.filter((e) => e.status === 'pendiente' && e.a_cargo).length,
      ...cif,
    },
    equipo,
    lugares,
  });
});
