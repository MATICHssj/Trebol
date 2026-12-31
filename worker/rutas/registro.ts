// Registro de actividad, fichas de persona, pendientes de cada quien y conteos de patio.
import { Hono } from 'hono';
import { HORAS_DEMORA, motivoNoConfirmar } from '../../shared/reglas';
import { administraPersonal, alcanceTotal, esLinea, nombreLinea, nombreRol } from '../../shared/roles';
import type { Pendiente } from '../../shared/tipos';
import { misAgencias, veClientes } from '../alcance';
import { modulosApagados } from '../ajustes';
import { requiereSesion, exigir } from '../auth';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, error, hoyMexico, nuevoId, texto } from '../util';
import { evento, SIN_PLACAS } from './carros';
import { pendientesOperacion } from './pendientes';

export const registro = new Hono<App>();
registro.use('/registro', requiereSesion);
registro.use('/personas/*', requiereSesion);
registro.use('/pendientes', requiereSesion);
registro.use('/conteos', requiereSesion);
registro.use('/conteos/*', requiereSesion);

/** Días sin conteo de patio a partir de los cuales se recuerda hacer uno. */
export const DIAS_CONTEO = 7;
/** Días en inventario a partir de los cuales un carro se considera de lento movimiento. */
export const DIAS_ANTIGUO = 90;

// Grupos de tipos de evento para filtrar el registro
const GRUPOS: Record<string, string[]> = {
  altas: ['creado'],
  bajas: ['eliminado', 'restaurado'],
  traslados: ['salida', 'llegada', 'cancelado', 'traspaso'],
  cambios: ['editado', 'precio', 'estado', 'ubicacion'],
  ventas: ['venta', 'entrega'],
  catalogo: ['catalogo'],
  avisos: ['reporte', 'conteo'],
  operacion: ['papeles', 'gasto', 'taller', 'cita', 'cotizacion', 'llaves', 'preparacion', 'caseta', 'dano', 'solicitud'],
};

/** Desde las 00:00 de la Ciudad de México (UTC−6) de una fecha AAAA-MM-DD. */
function inicioDia(d: string, masDias = 0): string {
  const t = Date.parse(`${d}T06:00:00.000Z`);
  if (!Number.isFinite(t)) error(400, 'Fecha inválida');
  return new Date(t + masDias * 86_400_000).toISOString();
}

const marcas = (n: number) => Array.from({ length: n }, () => '?').join(',');

// ---------------------------------------------------------------------------
// Registro de actividad: todo lo que pasó, en un solo lugar y con filtros.

registro.get('/registro', async (c) => {
  const u = c.var.user;
  const q = c.req.query();
  const grupo = q.tipo ?? '';
  const verPersonal = administraPersonal(u);
  // Cada quien ve lo que hizo; los gerentes, lo de sus agencias y su línea; Dirección, todo
  if (!verPersonal) {
    if (q.persona && q.persona !== u.id) return c.json({ entradas: [], hay_mas: false });
    q.persona = u.id;
  }
  const lugares = verPersonal && !alcanceTotal(u) ? JSON.stringify(u.agencias) : null;
  const EN = 'IN (SELECT value FROM json_each(?))';
  if (grupo === 'personal' && !verPersonal) error(403, 'Solo gerentes y Dirección pueden ver los cambios al personal.');

  const partes: string[] = [];
  const params: unknown[] = [];
  const desde = q.desde ? inicioDia(q.desde) : null;
  const hasta = q.hasta ? inicioDia(q.hasta, 1) : null;
  const antes = q.antes || null;
  const linea = verPersonal && esLinea(u.area) ? u.area : esLinea(q.linea) ? q.linea : null;
  const busca = (q.q ?? '').trim().toLowerCase();

  // Movimientos y cambios de los carros
  if (!grupo || GRUPOS[grupo]) {
    const w = ['1 = 1'];
    const p: unknown[] = [];
    if (grupo) {
      w.push(`e.type IN (${marcas(GRUPOS[grupo].length)})`);
      p.push(...GRUPOS[grupo]);
    }
    if (q.agencia) {
      w.push('(c.home_agency_id = ? OR c.agency_id = ?)');
      p.push(q.agencia, q.agencia);
    }
    if (q.persona) {
      w.push('e.user_id = ?');
      p.push(q.persona);
    }
    if (q.carro) {
      w.push('e.car_id = ?');
      p.push(q.carro);
    }
    if (linea) {
      w.push('c.condition = ?');
      p.push(linea);
    }
    if (lugares) {
      w.push(`(c.home_agency_id ${EN} OR c.agency_id ${EN})`);
      p.push(lugares, lugares);
    }
    if (busca) {
      w.push('(LOWER(e.message) LIKE ? OR c.search_text LIKE ?)');
      p.push(`%${busca}%`, `%${busca}%`);
    }
    if (desde) (w.push('e.created_at >= ?'), p.push(desde));
    if (hasta) (w.push('e.created_at < ?'), p.push(hasta));
    if (antes) (w.push('e.created_at < ?'), p.push(antes));
    partes.push(
      `SELECT 'carro' AS fuente, e.id AS id, e.type AS tipo, e.message AS message, e.created_at AS created_at, e.user_id AS user_id,
              u.name AS user_name, u.role AS user_role,
              e.car_id, c.brand || ' ' || c.model || COALESCE(' ' || c.year, '') AS car_label, c.condition,
              (c.deleted_at IS NOT NULL) AS quitado, COALESCE(ha.name, a.name) AS agency_name,
              NULL AS persona_id, NULL AS persona_name, NULL AS agency_id, c.cover_photo_id, c.color
         FROM car_events e
         JOIN cars c ON c.id = e.car_id
         LEFT JOIN users u ON u.id = e.user_id
         LEFT JOIN agencies a ON a.id = c.agency_id
         LEFT JOIN agencies ha ON ha.id = c.home_agency_id
        WHERE ${w.join(' AND ')}`,
    );
    params.push(...p);
  }

  // Conteos de patio
  if ((!grupo || grupo === 'conteos') && !linea && !q.carro) {
    const w = ['1 = 1'];
    const p: unknown[] = [];
    if (q.agencia) (w.push('k.agency_id = ?'), p.push(q.agencia));
    if (lugares) (w.push(`k.agency_id ${EN}`), p.push(lugares));
    if (q.persona) (w.push('k.user_id = ?'), p.push(q.persona));
    if (busca) (w.push('LOWER(ag.name) LIKE ?'), p.push(`%${busca}%`));
    if (desde) (w.push('k.created_at >= ?'), p.push(desde));
    if (hasta) (w.push('k.created_at < ?'), p.push(hasta));
    if (antes) (w.push('k.created_at < ?'), p.push(antes));
    partes.push(
      `SELECT 'conteo' AS fuente, k.id AS id, 'conteo' AS tipo,
              printf('Pasó lista en %s: encontró %d de %d%s%s.', ag.name, k.found, k.expected,
                     CASE WHEN k.missing > 0 THEN printf(', no encontró %d', k.missing) ELSE '' END,
                     CASE WHEN k.extra > 0 THEN printf(' y había %d de más', k.extra) ELSE '' END) AS message,
              k.created_at AS created_at, k.user_id AS user_id, u.name AS user_name, u.role AS user_role, NULL AS car_id, NULL AS car_label,
              NULL AS condition, 0 AS quitado, ag.name AS agency_name, NULL AS persona_id, NULL AS persona_name, k.agency_id AS agency_id,
              NULL AS cover_photo_id, NULL AS color
         FROM counts k
         JOIN agencies ag ON ag.id = k.agency_id
         LEFT JOIN users u ON u.id = k.user_id
        WHERE ${w.join(' AND ')}`,
    );
    params.push(...p);
  }

  // Cambios a agencias, bodegas y talleres
  if ((!grupo || grupo === 'lugares') && !linea && !q.carro) {
    const w = ['1 = 1'];
    const p: unknown[] = [];
    if (q.agencia) (w.push('le.agency_id = ?'), p.push(q.agencia));
    if (lugares) (w.push(`le.agency_id ${EN}`), p.push(lugares));
    // Cuánto se paga de comisión solo lo ven los gerentes
    if (!verPersonal) w.push("le.message NOT LIKE 'Comisión de %'");
    if (q.persona) (w.push('le.actor_id = ?'), p.push(q.persona));
    if (busca) (w.push('(LOWER(le.message) LIKE ? OR LOWER(le.agency_name) LIKE ?)'), p.push(`%${busca}%`, `%${busca}%`));
    if (desde) (w.push('le.created_at >= ?'), p.push(desde));
    if (hasta) (w.push('le.created_at < ?'), p.push(hasta));
    if (antes) (w.push('le.created_at < ?'), p.push(antes));
    partes.push(
      `SELECT 'lugar' AS fuente, le.id AS id, 'lugar' AS tipo, le.message AS message, le.created_at AS created_at,
              le.actor_id AS user_id, ac.name AS user_name, ac.role AS user_role, NULL AS car_id, NULL AS car_label, NULL AS condition,
              0 AS quitado, le.agency_name AS agency_name, NULL AS persona_id, NULL AS persona_name, le.agency_id AS agency_id,
              NULL AS cover_photo_id, NULL AS color
         FROM agency_events le
         LEFT JOIN users ac ON ac.id = le.actor_id
        WHERE ${w.join(' AND ')}`,
    );
    params.push(...p);
  }

  // Cambios al personal (solo quien administra personal)
  if ((!grupo || grupo === 'personal') && verPersonal && !linea && !q.carro) {
    const w = ['1 = 1'];
    const p: unknown[] = [];
    if (q.agencia) (w.push('EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = ue.user_id AND x.agency_id = ?)'), p.push(q.agencia));
    if (q.persona) (w.push('(ue.actor_id = ? OR ue.user_id = ?)'), p.push(q.persona, q.persona));
    if (lugares) (w.push(`EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = ue.user_id AND x.agency_id ${EN})`), p.push(lugares));
    if (busca) (w.push('(LOWER(ue.message) LIKE ? OR LOWER(pe.name) LIKE ?)'), p.push(`%${busca}%`, `%${busca}%`));
    if (desde) (w.push('ue.created_at >= ?'), p.push(desde));
    if (hasta) (w.push('ue.created_at < ?'), p.push(hasta));
    if (antes) (w.push('ue.created_at < ?'), p.push(antes));
    partes.push(
      `SELECT 'personal' AS fuente, ue.id AS id, 'personal' AS tipo, ue.message AS message, ue.created_at AS created_at,
              ue.actor_id AS user_id, ac.name AS user_name, ac.role AS user_role, NULL AS car_id, NULL AS car_label, NULL AS condition,
              0 AS quitado, NULL AS agency_name, ue.user_id AS persona_id, pe.name AS persona_name, NULL AS agency_id,
              NULL AS cover_photo_id, NULL AS color
         FROM user_events ue
         JOIN users pe ON pe.id = ue.user_id
         LEFT JOIN users ac ON ac.id = ue.actor_id
        WHERE ${w.join(' AND ')}`,
    );
    params.push(...p);
  }

  if (!partes.length) return c.json({ entradas: [], hay_mas: false });
  const limite = Math.min(Math.max(Number(q.limite) || 80, 1), 500);
  const { results } = await c.env.DB.prepare(`${partes.join(' UNION ALL ')} ORDER BY created_at DESC LIMIT ?`)
    .bind(...params, limite + 1)
    .all();
  return c.json({ entradas: results.slice(0, limite), hay_mas: results.length > limite });
});

// ---------------------------------------------------------------------------
// Ficha de una persona: quién es, cómo contactarla y lo que ha hecho.

registro.get('/personas/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const yo = c.var.user;
  const p = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.phone, u.status, u.role, u.area, u.agency_id, a.name AS agency_name, u.created_at, u.last_login_at,
              (SELECT GROUP_CONCAT(ag.name, ', ') FROM user_agencies ua JOIN agencies ag ON ag.id = ua.agency_id WHERE ua.user_id = u.id) AS agencias,
              (SELECT GROUP_CONCAT(ua.agency_id) FROM user_agencies ua WHERE ua.user_id = u.id) AS agencias_ids
         FROM users u LEFT JOIN agencies a ON a.id = u.agency_id WHERE u.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown> & { status: string; role: string; area: string | null; agency_id: string | null; agencias_ids: string | null }>();
  if (!p) error(404, 'No existe esa persona');
  const admin = administraPersonal(yo);
  if (p.status !== 'activo' && !admin && yo.id !== id) error(404, 'No existe esa persona');

  // Cuánto vendió y qué ha hecho alguien: lo ve esa persona, y sus gerentes lo de su línea
  const ags = [p.agency_id, ...(p.agencias_ids ?? '').split(',')];
  const suGerente = admin && (alcanceTotal(yo) || (ags.some((a) => a && yo.agencias.includes(a)) && (!esLinea(yo.area) || !p.area || p.area === yo.area)));
  const veCifras = yo.id === id || suGerente;
  const deLinea = yo.id !== id && esLinea(yo.area) ? yo.area : null;

  const [cifras, lleva] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM car_events WHERE user_id = ?1 AND type = 'creado') AS altas,
           (SELECT COUNT(*) FROM car_events WHERE user_id = ?1 AND type = 'eliminado') AS bajas,
           (SELECT COUNT(*) FROM movements WHERE started_by = ?1) AS salidas,
           (SELECT COUNT(*) FROM movements WHERE closed_by = ?1 AND status = 'entregado') AS recibidos,
           (SELECT COUNT(*) FROM movements WHERE driver_id = ?1) AS llevados,
           (SELECT COUNT(*) FROM counts WHERE user_id = ?1) AS conteos,
           (SELECT COUNT(*) FROM reports WHERE created_by = ?1) AS avisos,
           (SELECT COUNT(*) FROM cars WHERE sold_by = ?1 AND status = 'vendido' AND deleted_at IS NULL AND (?2 IS NULL OR condition = ?2)) AS ventas,
           (SELECT COUNT(*) FROM cars WHERE reserved_by = ?1 AND status = 'apartado' AND deleted_at IS NULL AND (?2 IS NULL OR condition = ?2)) AS apartados`,
      )
      .bind(id, deLinea),
    db
      .prepare(
        `SELECT c.id, c.brand, c.model, c.year, c.color, m.started_at, ta.name AS to_name
           FROM movements m JOIN cars c ON c.id = m.car_id LEFT JOIN agencies ta ON ta.id = m.to_agency_id
          WHERE m.driver_id = ? AND m.status = 'transito'`,
      )
      .bind(id),
  ]);
  return c.json({
    id: p.id,
    name: p.name,
    // Datos de contacto: los ve el equipo para poder llamar a quien lleva un carro
    email: p.email,
    phone: p.phone,
    status: p.status,
    role: p.role,
    puesto: nombreRol(p.role),
    area: p.area,
    linea: nombreLinea(p.area),
    agency_name: p.agency_name,
    agencias: p.agencias ?? p.agency_name ?? null,
    created_at: p.created_at,
    last_login_at: admin ? p.last_login_at : null,
    cifras: veCifras ? (cifras.results[0] ?? {}) : null,
    lleva_ahora: lleva.results.map((r) => ({ car_id: r.id, car_label: `${r.brand} ${r.model} ${r.year ?? ''}`.trim(), color: r.color, desde: r.started_at, hacia: r.to_name })),
  });
});

// ---------------------------------------------------------------------------
// Lo que le toca a cada quien hoy

registro.get('/pendientes', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const mias = await misAgencias(db, u);
  const items: Pendiente[] = [];
  const linea = esLinea(u.area) ? u.area : null;
  const enMias = (col: string) => (mias.length ? `${col} IN (${marcas(mias.length)})` : '0');

  // Carros en camino: los que vienen a mis agencias, los que llevo yo y los que van tarde
  const { results: enCamino } = await db
    .prepare(
      `SELECT m.id, m.car_id, m.to_agency_id, ta.name AS to_agency_name, ta.kind AS to_agency_kind, m.from_agency_id,
              m.driver_id, m.started_by AS started_by_id, m.started_at, c.brand, c.model, c.year
         FROM movements m
         JOIN cars c ON c.id = m.car_id AND c.deleted_at IS NULL
         JOIN agencies ta ON ta.id = m.to_agency_id
        WHERE m.status = 'transito'
        ORDER BY m.started_at`,
    )
    .all<{
      id: string; car_id: string; to_agency_id: string; to_agency_name: string; to_agency_kind: 'agencia'; from_agency_id: string | null;
      driver_id: string | null; started_by_id: string | null; started_at: string; brand: string; model: string; year: number | null;
    }>();
  const etiqueta = (r: { brand: string; model: string; year: number | null }) => `${r.brand} ${r.model}${r.year ? ` ${r.year}` : ''}`;
  const llevo = enCamino.filter((r) => r.driver_id === u.id);
  for (const r of llevo) {
    items.push({
      clave: `llevas-${r.id}`,
      nivel: 'atencion',
      icono: 'llevas',
      titulo: `Llevas el ${etiqueta(r)} a ${r.to_agency_name}`,
      detalle: 'Cuando lo entregues, quien lo recibe confirma la llegada.',
      enlace: `/carros/${r.car_id}`,
      n: 1,
    });
  }
  if (u.permissions.includes('carros.mover')) {
    const porConfirmar = enCamino.filter(
      (r) => r.driver_id !== u.id && (mias.includes(r.to_agency_id) || r.started_by_id === u.id) && !motivoNoConfirmar(u, r),
    );
    if (porConfirmar.length) {
      const destinos = [...new Set(porConfirmar.map((r) => r.to_agency_name))];
      items.push({
        clave: 'llegadas',
        nivel: 'urgente',
        icono: 'llegada',
        titulo: porConfirmar.length === 1 ? `Confirma la llegada del ${etiqueta(porConfirmar[0])}` : `${porConfirmar.length} carros por confirmar llegada`,
        detalle: `Vienen a ${destinos.join(', ')}. Confírmalos cuando estén en el patio.`,
        enlace: porConfirmar.length === 1 ? `/carros/${porConfirmar[0].car_id}` : '/movimientos?estado=transito',
        n: porConfirmar.length,
      });
    }
  }
  const limite = Date.now() - HORAS_DEMORA * 3_600_000;
  const tarde = enCamino.filter(
    (r) => Date.parse(r.started_at) < limite && (mias.includes(r.to_agency_id) || (r.from_agency_id && mias.includes(r.from_agency_id)) || r.driver_id === u.id),
  );
  if (tarde.length) {
    items.push({
      clave: 'demorados',
      nivel: 'urgente',
      icono: 'demora',
      titulo: tarde.length === 1 ? `El ${etiqueta(tarde[0])} lleva más de ${HORAS_DEMORA} h en camino` : `${tarde.length} traslados llevan más de ${HORAS_DEMORA} h`,
      detalle: 'Confirmen si ya llegó o avisen dónde está.',
      enlace: tarde.length === 1 ? `/carros/${tarde[0].car_id}` : '/movimientos?estado=transito',
      n: tarde.length,
    });
  }

  await pendientesOperacion(db, u, mias, linea, items);

  // Apartados: los míos que vencen hoy o ya vencieron, y (para gerentes) los vencidos de mis agencias
  const hoy = hoyMexico();
  const { results: misApartados } = await db
    .prepare(
      `SELECT c.id, c.brand, c.model, c.year, c.reserved_for, c.reserved_until FROM cars c
        WHERE c.deleted_at IS NULL AND c.status = 'apartado' AND c.reserved_by = ? AND c.reserved_until IS NOT NULL AND c.reserved_until <= ?
        ORDER BY c.reserved_until`,
    )
    .bind(u.id, hoy)
    .all<{ id: string; brand: string; model: string; year: number | null; reserved_for: string | null; reserved_until: string }>();
  for (const a of misApartados) {
    const vencido = a.reserved_until < hoy;
    items.push({
      clave: `apartado-${a.id}`,
      nivel: vencido ? 'urgente' : 'atencion',
      icono: 'apartado',
      titulo: `Tu apartado del ${etiqueta(a)} ${vencido ? 'ya venció' : 'vence hoy'}`,
      detalle: `${a.reserved_for ? `Cliente: ${a.reserved_for}. ` : ''}Confirma la venta, cambia la fecha o libéralo para que otro lo pueda ofrecer.`,
      enlace: `/carros/${a.id}`,
      n: 1,
    });
  }
  if (mias.length && (u.permissions.includes('catalogo.gestionar') || administraPersonal(u))) {
    const r = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM cars c WHERE c.deleted_at IS NULL AND c.status = 'apartado' AND c.reserved_until < ?
            AND (c.reserved_by IS NULL OR c.reserved_by != ?) AND ${enMias('c.home_agency_id')}${linea ? ' AND c.condition = ?' : ''}`,
      )
      .bind(hoy, u.id, ...mias, ...(linea ? [linea] : []))
      .first<{ n: number }>();
    if (r?.n) {
      items.push({
        clave: 'apartados-vencidos',
        nivel: 'atencion',
        icono: 'apartado',
        titulo: r.n === 1 ? '1 apartado vencido en tus agencias' : `${r.n} apartados vencidos en tus agencias`,
        detalle: 'Pregunta al asesor si sigue en pie o libéralos.',
        enlace: '/buscar?estado=apartado&apartado=vencido',
        n: r.n,
      });
    }
  }

  // Avisos de ubicación por resolver
  if (u.permissions.includes('reportes.resolver')) {
    const r = await db
      .prepare(
        `SELECT COUNT(DISTINCT r.car_id) AS n FROM reports r JOIN cars c ON c.id = r.car_id AND c.deleted_at IS NULL
          WHERE r.status = 'abierto' AND (${enMias('c.agency_id')} OR ${enMias('c.home_agency_id')} OR ${enMias('r.agency_id')})`,
      )
      .bind(...mias, ...mias, ...mias)
      .first<{ n: number }>();
    if (r?.n) {
      items.push({
        clave: 'avisos',
        nivel: 'urgente',
        icono: 'aviso',
        titulo: r.n === 1 ? '1 carro con la ubicación en duda' : `${r.n} carros con la ubicación en duda`,
        detalle: 'Alguien avisó que no está donde dice la app. Revísalo y confirma o descarta el aviso.',
        enlace: '/buscar?agencia=revisar',
        n: r.n,
      });
    }
  }

  // Cuentas por aprobar
  if (administraPersonal(u)) {
    const todas = alcanceTotal(u);
    const r = await db
      .prepare(
        `SELECT COUNT(*) AS n FROM users p WHERE p.status = 'pendiente'${
          todas
            ? ''
            : ` AND (NOT EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = p.id)
                    OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = p.id AND ${enMias('x.agency_id')}))`
        }`,
      )
      .bind(...(todas ? [] : mias))
      .first<{ n: number }>();
    if (r?.n) {
      items.push({
        clave: 'cuentas',
        nivel: 'atencion',
        icono: 'cuentas',
        titulo: r.n === 1 ? '1 persona espera que aprueben su cuenta' : `${r.n} personas esperan que aprueben su cuenta`,
        detalle: 'Apruébala y dale su puesto y agencia.',
        enlace: '/personal',
        n: r.n,
      });
    }
  }

  // Datos por completar y carros de lento movimiento (de mis agencias y mi línea)
  if (mias.length && (u.permissions.includes('carros.editar') || u.permissions.includes('carros.agregar'))) {
    const fl = linea ? ' AND c.condition = ?' : '';
    const pl = linea ? [linea] : [];
    const r = await db
      .prepare(
        `SELECT SUM(c.cover_photo_id IS NULL) AS sin_foto, SUM(c.price IS NULL) AS sin_precio, SUM(${SIN_PLACAS}) AS sin_placas,
                SUM(c.created_at <= ?) AS antiguos
           FROM cars c WHERE c.deleted_at IS NULL AND c.status != 'vendido' AND ${enMias('c.home_agency_id')}${fl}`,
      )
      .bind(new Date(Date.now() - DIAS_ANTIGUO * 86_400_000).toISOString(), ...mias, ...pl)
      .first<{ sin_foto: number | null; sin_precio: number | null; sin_placas: number | null; antiguos: number | null }>();
    const unaAgencia = u.agencias.length === 1 && !alcanceTotal(u) ? `&de=${u.agencias[0]}` : '';
    const tl = linea ? `&tipo=${linea}` : '';
    if (r?.sin_foto) {
      items.push({
        clave: 'sin-foto',
        nivel: 'info',
        icono: 'foto',
        titulo: r.sin_foto === 1 ? '1 carro sin foto' : `${r.sin_foto} carros sin foto`,
        detalle: 'Con foto se reconocen más rápido en el patio y se ven mejor al escanear el QR.',
        enlace: `/buscar?falta=foto${unaAgencia}${tl}`,
        n: r.sin_foto,
      });
    }
    if (r?.sin_precio) {
      items.push({
        clave: 'sin-precio',
        nivel: 'info',
        icono: 'precio',
        titulo: r.sin_precio === 1 ? '1 carro sin precio' : `${r.sin_precio} carros sin precio`,
        detalle: 'Ponle precio para que el asesor lo pueda ofrecer.',
        enlace: `/buscar?falta=precio${unaAgencia}${tl}`,
        n: r.sin_precio,
      });
    }
    if (r?.sin_placas) {
      items.push({
        clave: 'sin-placas',
        nivel: 'atencion',
        icono: 'placas',
        titulo: r.sin_placas === 1 ? '1 seminuevo sin placas' : `${r.sin_placas} seminuevos sin placas`,
        detalle: 'Escríbelas o sube su foto, para saber que es ese auto y no repetirlo.',
        enlace: `/buscar?falta=placas${unaAgencia}${tl}`,
        n: r.sin_placas,
      });
    }
    if (r?.antiguos && (u.permissions.includes('catalogo.gestionar') || administraPersonal(u))) {
      items.push({
        clave: 'antiguos',
        nivel: 'atencion',
        icono: 'antiguo',
        titulo: r.antiguos === 1 ? `1 carro lleva más de ${DIAS_ANTIGUO} días en inventario` : `${r.antiguos} carros llevan más de ${DIAS_ANTIGUO} días en inventario`,
        detalle: 'Considera una oferta o moverlos a otra agencia.',
        enlace: `/buscar?dias=${DIAS_ANTIGUO}&agrupar=antiguedad${unaAgencia}${tl}`,
        n: r.antiguos,
      });
    }
  }

  // Conteo de patio: si en alguna de mis agencias no se ha pasado lista en una semana
  if (u.permissions.includes('carros.mover') && u.agencias.length) {
    const propias = alcanceTotal(u) ? [] : u.agencias;
    if (propias.length) {
      const { results } = await db
        .prepare(
          `SELECT a.id, a.name, (SELECT MAX(k.created_at) FROM counts k WHERE k.agency_id = a.id) AS ultimo,
                  (SELECT COUNT(*) FROM cars c WHERE c.agency_id = a.id AND c.transit_id IS NULL AND c.deleted_at IS NULL AND c.delivered_at IS NULL) AS carros
             FROM agencies a WHERE a.active = 1 AND a.id IN (${marcas(propias.length)})`,
        )
        .bind(...propias)
        .all<{ id: string; name: string; ultimo: string | null; carros: number }>();
      const limiteConteo = Date.now() - DIAS_CONTEO * 86_400_000;
      for (const a of results.filter((x) => x.carros > 0 && (!x.ultimo || Date.parse(x.ultimo) < limiteConteo))) {
        const dias = a.ultimo ? Math.floor((Date.now() - Date.parse(a.ultimo)) / 86_400_000) : null;
        items.push({
          clave: `conteo-${a.id}`,
          nivel: 'info',
          icono: 'conteo',
          titulo: `Pasa lista en ${a.name}`,
          detalle: dias === null ? `Nunca se ha hecho un conteo de patio. Son ${a.carros} carros.` : `El último conteo fue hace ${dias} días. Son ${a.carros} carros.`,
          enlace: `/conteo/${a.id}`,
          n: a.carros,
        });
      }
    }
  }

  const peso = { urgente: 0, atencion: 1, info: 2 };
  // Lo de los módulos apagados no se pide
  const apagados = await modulosApagados(db);
  const MODULO: Record<string, string> = { taller: 'taller', papeles: 'papeles', cita: 'citas', avaluo: 'avaluos', guardia: 'guardias', cliente: 'prospectos', solicitud: 'solicitudes' };
  const visibles = items.filter((x) => !apagados.includes(MODULO[x.icono] ?? ''));
  visibles.sort((a, b) => peso[a.nivel] - peso[b.nivel]);
  return c.json(visibles);
});

// ---------------------------------------------------------------------------
// Conteo de patio: pasar lista a los carros de una agencia

const SELECT_CONTEO = `
  SELECT k.id, k.agency_id, ag.name AS agency_name, k.user_id, u.name AS user_name, k.started_at, k.created_at,
         k.expected, k.found, k.missing, k.extra, k.notes
    FROM counts k JOIN agencies ag ON ag.id = k.agency_id LEFT JOIN users u ON u.id = k.user_id`;

registro.get('/conteos', async (c) => {
  const agencia = c.req.query('agencia');
  const { results } = await c.env.DB.prepare(`${SELECT_CONTEO}${agencia ? ' WHERE k.agency_id = ?' : ''} ORDER BY k.created_at DESC LIMIT 30`)
    .bind(...(agencia ? [agencia] : []))
    .all();
  return c.json(results);
});

registro.get('/conteos/:id', async (c) => {
  const db = c.env.DB;
  const k = await db.prepare(`${SELECT_CONTEO} WHERE k.id = ?`).bind(c.req.param('id')).first();
  if (!k) error(404, 'No existe ese conteo');
  const { results } = await db
    .prepare(
      `SELECT i.car_id, i.result, c.brand, c.model, c.year, c.version, c.color, c.plates, c.stock_number, c.condition, c.cover_photo_id,
              a.name AS agency_name, (c.transit_id IS NOT NULL) AS en_transito, (c.deleted_at IS NOT NULL) AS quitado
         FROM count_items i JOIN cars c ON c.id = i.car_id LEFT JOIN agencies a ON a.id = c.agency_id
        WHERE i.count_id = ? ORDER BY CASE i.result WHEN 'faltante' THEN 0 WHEN 'de_mas' THEN 1 ELSE 2 END, c.brand, c.model`,
    )
    .bind(c.req.param('id'))
    .all();
  return c.json({ ...k, carros: results });
});

registro.post('/conteos', async (c) => {
  exigir(c, 'carros.mover');
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const agencia = texto(b.agency_id, 40);
  if (!agencia) error(400, 'Elige la agencia donde pasaste lista');
  const ag = await db.prepare('SELECT id, name FROM agencies WHERE id = ? AND active = 1').bind(agencia).first<{ id: string; name: string }>();
  if (!ag) error(400, 'Esa agencia no existe');
  const lista = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((x) => String(x)).filter((x) => /^[a-z0-9]{6,32}$/i.test(x)))] : []);
  const vistos = lista(b.encontrados);
  if (vistos.length > 2000) error(400, 'Demasiados carros en un conteo');
  const notas = texto(b.notas, 500);
  const avisar = b.avisar === true;
  const inicio = typeof b.started_at === 'string' && !Number.isNaN(Date.parse(b.started_at)) ? new Date(b.started_at).toISOString() : ahora();

  // Lo que la app dice que hay en la agencia (sin contar los que van en camino)
  const { results: esperados } = await db
    .prepare(
      `SELECT c.id, c.brand, c.model, c.year FROM cars c
        WHERE c.agency_id = ? AND c.transit_id IS NULL AND c.deleted_at IS NULL AND c.delivered_at IS NULL`,
    )
    .bind(agencia)
    .all<{ id: string; brand: string; model: string; year: number | null }>();
  if (!vistos.length && esperados.length) {
    error(400, `No marcaste ningún carro como encontrado. La app dice que en ${ag.name} hay ${esperados.length}: escanéalos o márcalos en la lista.`);
  }
  const idsEsperados = new Set(esperados.map((x) => x.id));
  const encontrados = vistos.filter((id) => idsEsperados.has(id));
  const faltantes = esperados.filter((x) => !vistos.includes(x.id));
  // Los que se vieron aquí aunque la app dice que están en otro lado
  const otros = vistos.filter((id) => !idsEsperados.has(id));
  const deMas = otros.length
    ? (
        await db
          .prepare(
            `SELECT c.id, a.name AS agency_name, (c.transit_id IS NOT NULL) AS en_transito
               FROM cars c LEFT JOIN agencies a ON a.id = c.agency_id
              WHERE c.deleted_at IS NULL AND c.id IN (${marcas(otros.length)})`,
          )
          .bind(...otros)
          .all<{ id: string; agency_name: string | null; en_transito: number }>()
      ).results
    : [];

  const t = ahora();
  const id = nuevoId();
  const s: D1PreparedStatement[] = [
    db
      .prepare(
        'INSERT INTO counts (id, agency_id, user_id, started_at, created_at, expected, found, missing, extra, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(id, agencia, u.id, inicio, t, esperados.length, encontrados.length, faltantes.length, deMas.length, notas),
  ];
  const item = db.prepare('INSERT INTO count_items (count_id, car_id, result) VALUES (?, ?, ?)');
  const visto = db.prepare('UPDATE cars SET seen_at = ?, seen_by = ?, seen_agency_id = ? WHERE id = ?');
  for (const cid of encontrados) s.push(item.bind(id, cid, 'encontrado'), visto.bind(t, u.id, agencia, cid));
  for (const f of faltantes) {
    s.push(item.bind(id, f.id, 'faltante'));
    s.push(evento(db, f.id, u.id, 'conteo', `En el conteo de patio de ${ag.name} no se encontró.${avisar ? ' Dejó aviso de que no está.' : ''}`));
    if (avisar) {
      s.push(
        db
          .prepare(`INSERT OR IGNORE INTO reports (id, car_id, agency_id, notes, status, created_by, created_at) VALUES (?, ?, NULL, ?, 'abierto', ?, ?)`)
          .bind(nuevoId(), f.id, `Conteo de patio: no estaba en ${ag.name}.`, u.id, t),
      );
    }
  }
  for (const d of deMas) {
    s.push(item.bind(id, d.id, 'de_mas'), visto.bind(t, u.id, agencia, d.id));
    const decia = d.en_transito ? 'iba en camino' : `estaba en ${d.agency_name ?? 'otro lugar'}`;
    s.push(evento(db, d.id, u.id, 'conteo', `En el conteo de patio se encontró en ${ag.name}, aunque la app decía que ${decia}.${avisar ? ' Dejó aviso.' : ''}`));
    if (avisar) {
      s.push(
        db
          .prepare(`INSERT OR IGNORE INTO reports (id, car_id, agency_id, notes, status, created_by, created_at) VALUES (?, ?, ?, ?, 'abierto', ?, ?)`)
          .bind(nuevoId(), d.id, agencia, `Conteo de patio: estaba en ${ag.name}.`, u.id, t),
      );
    }
  }
  await db.batch(s);
  return c.json({ id, esperados: esperados.length, encontrados: encontrados.length, faltantes: faltantes.length, de_mas: deMas.length }, 201);
});
