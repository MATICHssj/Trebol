// Guardias: quién se queda más tiempo en cada agencia, y cambios entre compañeros.
import { Hono } from 'hono';
import { GUARDIAS, hora12, nombreGuardia } from '../../shared/operacion';
import { administraPersonal, alcanceTotal } from '../../shared/roles';
import type { Guardia } from '../../shared/tipos';
import { requiereSesion } from '../auth';
import { avisar, personalDe } from '../avisos';
import type { App, UsuarioSesion } from '../tipos';
import { ahora, error, fechaOpcional, hoyMexico, nuevoId, texto } from '../util';
import { agenciaResponsable } from './carros';

export const SELECT_GUARDIA = `
  SELECT g.id, g.agency_id, a.name AS agency_name, g.user_id, u.name AS user_name, u.role AS user_role, u.phone AS user_phone, g.day, g.kind, g.starts, g.ends,
         g.note, g.swap_to, su.name AS swap_to_name
    FROM guards g
    JOIN agencies a ON a.id = g.agency_id
    JOIN users u ON u.id = g.user_id
    LEFT JOIN users su ON su.id = g.swap_to`;

export const guardias = new Hono<App>();
guardias.use('*', requiereSesion);

/** Organiza las guardias de una agencia: su gerente, o Dirección. */
const organiza = (u: UsuarioSesion, agencia: string) => administraPersonal(u) && (alcanceTotal(u) || u.agencias.includes(agencia));
const exigirOrganiza = (u: UsuarioSesion, agencia: string) => {
  if (!organiza(u, agencia)) error(403, 'Las guardias las organiza el gerente de la agencia.');
};

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dia = (d: string) => `${DIAS[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${Number(d.slice(8))}/${d.slice(5, 7)}`;

/** Todo el personal puede ver quién está de guardia en cualquier agencia (para saber a quién hablarle). */
guardias.get('/', async (c) => {
  const q = c.req.query();
  const desde = fechaOpcional(q.desde, 'Desde') ?? hoyMexico();
  const hasta = fechaOpcional(q.hasta, 'Hasta') ?? desde;
  const w = ['g.day >= ?', 'g.day <= ?', "u.status = 'activo'"];
  const p: unknown[] = [desde, hasta];
  if (q.agencia) (w.push('g.agency_id = ?'), p.push(q.agencia));
  if (q.de === 'mias') (w.push('(g.user_id = ? OR g.swap_to = ?)'), p.push(c.var.user.id, c.var.user.id));
  const { results } = await c.env.DB.prepare(`${SELECT_GUARDIA} WHERE ${w.join(' AND ')} ORDER BY g.day, g.starts, u.name LIMIT 1000`)
    .bind(...p)
    .all<Guardia>();
  return c.json(results);
});

function horario(b: Record<string, unknown>) {
  const kind = String(b.kind ?? '');
  if (!GUARDIAS.some((g) => g.clave === kind)) error(400, 'Elige qué tipo de guardia es');
  const hora = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : error(400, 'Revisa la hora de entrada y de salida'));
  const starts = hora(b.starts);
  const ends = hora(b.ends);
  if (ends <= starts) error(400, 'La hora de salida debe ser después de la de entrada');
  return { kind, starts, ends, note: texto(b.note, 200) };
}

/** Poner una o varias guardias con el mismo horario. */
guardias.post('/', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const b = await c.req.json<Record<string, unknown>>();
  const agencia = texto(b.agency_id, 40);
  if (!agencia) error(400, 'Elige la agencia');
  exigirOrganiza(u, agencia);
  const nombreAg = await agenciaResponsable(db, agencia);
  const h = horario(b);
  const pedidas = Array.isArray(b.turnos) ? (b.turnos as { user_id?: unknown; day?: unknown }[]).slice(0, 200) : [];
  const hoy = hoyMexico();
  const turnos = pedidas.map((t) => ({ user_id: String(t.user_id ?? ''), day: fechaOpcional(t.day, 'Día') ?? '' })).filter((t) => t.user_id && t.day);
  if (!turnos.length) error(400, 'Elige quién se queda y qué día');
  if (turnos.some((t) => t.day < hoy)) error(400, 'No se puede poner una guardia en un día que ya pasó.');

  const { results: gente } = await db
    .prepare(
      `SELECT DISTINCT u.id, u.name FROM users u WHERE u.status = 'activo' AND u.id IN (SELECT json_extract(value, '$.user_id') FROM json_each(?1))
          AND (u.agency_id = ?2 OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = u.id AND x.agency_id = ?2))`,
    )
    .bind(JSON.stringify(turnos), agencia)
    .all<{ id: string; name: string }>();
  const nombres = new Map(gente.map((p) => [p.id, p.name]));
  if (turnos.some((t) => !nombres.has(t.user_id))) error(400, `Solo se puede poner de guardia a personal activo de ${nombreAg}.`);
  const { results: ya } = await db
    .prepare("SELECT g.user_id, g.day FROM guards g JOIN json_each(?) j ON g.user_id = json_extract(j.value, '$.user_id') AND g.day = json_extract(j.value, '$.day')")
    .bind(JSON.stringify(turnos))
    .all<{ user_id: string; day: string }>();
  if (ya.length) error(409, `${nombres.get(ya[0].user_id)} ya tiene guardia el ${dia(ya[0].day)}.`);

  const t = ahora();
  try {
    await db
      .prepare(
        `INSERT INTO guards (id, agency_id, user_id, day, kind, starts, ends, note, created_by, created_at)
         SELECT json_extract(value, '$.id'), ?, json_extract(value, '$.user_id'), json_extract(value, '$.day'), ?, ?, ?, ?, ?, ? FROM json_each(?)`,
      )
      .bind(agencia, h.kind, h.starts, h.ends, h.note, u.id, t, JSON.stringify(turnos.map((x) => ({ ...x, id: nuevoId() }))))
      .run();
  } catch (e) {
    if (/UNIQUE/i.test(String((e as Error)?.message))) error(409, 'Una persona solo puede tener una guardia por día. Revisa la lista.');
    throw e;
  }
  for (const id of nombres.keys()) {
    if (id === u.id) continue;
    const dias = turnos.filter((x) => x.user_id === id).map((x) => x.day).sort();
    if (!dias.length) continue;
    await avisar(c, [id], {
      kind: 'guardia',
      title: dias.length === 1 ? `Te toca guardia el ${dia(dias[0])}` : `Te tocan ${dias.length} guardias`,
      body: `${nombreGuardia(h.kind)} en ${nombreAg}, de ${hora12(h.starts)} a ${hora12(h.ends)}${dias.length > 1 ? ` (${dias.map(dia).join(', ')})` : ''}`,
      link: `/guardias?dia=${dias[0]}`,
    });
  }
  return c.json({ ok: true, n: turnos.length }, 201);
});

async function buscar(db: D1Database, id: string): Promise<Guardia> {
  const g = await db.prepare(`${SELECT_GUARDIA} WHERE g.id = ?`).bind(id).first<Guardia>();
  if (!g) error(404, 'Esa guardia ya no está');
  return g;
}

guardias.delete('/:id', async (c) => {
  const g = await buscar(c.env.DB, c.req.param('id'));
  exigirOrganiza(c.var.user, g.agency_id);
  if (g.day < hoyMexico()) error(409, 'Esa guardia ya pasó: se queda en la cuenta.');
  await c.env.DB.prepare('DELETE FROM guards WHERE id = ?').bind(g.id).run();
  if (g.user_id !== c.var.user.id) {
    await avisar(c, [g.user_id], { kind: 'guardia', title: `Ya no tienes guardia el ${dia(g.day)}`, body: `La quitó ${c.var.user.name}.`, link: `/guardias?dia=${g.day}` });
  }
  return c.json({ ok: true });
});

/** Pasa la guardia a otra persona de la agencia. */
async function pasar(db: D1Database, g: Guardia, a: string) {
  const p = await db
    .prepare(
      `SELECT u.name FROM users u WHERE u.id = ?1 AND u.status = 'activo'
          AND (u.agency_id = ?2 OR EXISTS (SELECT 1 FROM user_agencies x WHERE x.user_id = u.id AND x.agency_id = ?2))`,
    )
    .bind(a, g.agency_id)
    .first<{ name: string }>();
  if (!p) error(400, `La guardia solo la puede cubrir alguien de ${g.agency_name}.`);
  if (await db.prepare('SELECT 1 AS x FROM guards WHERE user_id = ? AND day = ?').bind(a, g.day).first()) error(409, `${p.name} ya tiene guardia ese día.`);
  return p.name;
}

/** Pedirle a un compañero que la cubra; un gerente la cambia directo. */
guardias.post('/:id/cambio', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const g = await buscar(db, c.req.param('id'));
  if (g.day < hoyMexico()) error(409, 'Esa guardia ya pasó.');
  const jefe = organiza(u, g.agency_id);
  if (g.user_id !== u.id && !jefe) error(403, 'Solo quien tiene la guardia o su gerente la puede cambiar.');
  const b = await c.req.json<Record<string, unknown>>();
  const a = texto(b.a, 40);
  if (!a || a === g.user_id) error(400, 'Elige a quién se la pasas');
  const nombre = await pasar(db, g, a);
  if (jefe) {
    await db.prepare('UPDATE guards SET user_id = ?, swap_to = NULL WHERE id = ?').bind(a, g.id).run();
    await avisar(c, [a, g.user_id].filter((x) => x !== u.id), {
      kind: 'guardia',
      title: `Cambio de guardia el ${dia(g.day)}: ahora le toca a ${nombre}`,
      body: `${g.agency_name}, de ${hora12(g.starts)} a ${hora12(g.ends)} Lo cambió ${u.name}.`,
      link: `/guardias?dia=${g.day}`,
    });
  } else {
    await db.prepare('UPDATE guards SET swap_to = ? WHERE id = ?').bind(a, g.id).run();
    await avisar(c, [a], {
      kind: 'guardia',
      title: `${u.name} te pide que cubras su guardia del ${dia(g.day)}`,
      body: `${g.agency_name}, de ${hora12(g.starts)} a ${hora12(g.ends)} Entra para aceptarla o decir que no puedes.`,
      link: `/guardias?dia=${g.day}`,
    });
  }
  return c.json({ ok: true, directo: jefe });
});

guardias.post('/:id/respuesta', async (c) => {
  const db = c.env.DB;
  const u = c.var.user;
  const g = await buscar(db, c.req.param('id'));
  const suya = g.user_id === u.id;
  if (!g.swap_to || (g.swap_to !== u.id && !suya)) error(409, 'Esa petición ya no está vigente.');
  const b = await c.req.json<Record<string, unknown>>();
  const acepta = b.acepta === true && g.swap_to === u.id;
  if (acepta && g.day < hoyMexico()) error(409, 'Esa guardia ya pasó.');
  if (acepta) await pasar(db, g, u.id);
  await db
    .prepare(acepta ? 'UPDATE guards SET user_id = swap_to, swap_to = NULL WHERE id = ? AND swap_to = ?' : 'UPDATE guards SET swap_to = NULL WHERE id = ? AND swap_to = ?')
    .bind(g.id, g.swap_to)
    .run();
  if (!suya) {
    await avisar(c, [g.user_id], {
      kind: 'guardia',
      title: acepta ? `${u.name} cubre tu guardia del ${dia(g.day)}` : `${u.name} no puede cubrir tu guardia del ${dia(g.day)}`,
      body: acepta ? 'Ya no te toca.' : 'Sigue siendo tuya. Puedes pedírselo a alguien más.',
      link: `/guardias?dia=${g.day}`,
    });
    if (acepta) {
      await avisar(c, (await personalDe(db, g.agency_id, 'usuarios.agencia', { menos: u.id })).filter((x) => x !== g.user_id), {
        kind: 'guardia',
        title: `${u.name} cubre a ${g.user_name} el ${dia(g.day)}`,
        body: `Guardia de ${g.agency_name}, de ${hora12(g.starts)} a ${hora12(g.ends)}`,
        link: `/guardias?dia=${g.day}`,
      });
    }
  }
  return c.json({ ok: true });
});
