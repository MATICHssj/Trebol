// Lo que ya no hace falta guardar: cuánto ocupa, qué toca borrar y borrarlo.
import { BORRADO_INICIAL, DIAS_AVISO_BORRADO, PLAZOS, type AjustesBorrado, type GrupoBorrar, type Plazo } from '../shared/datos';
import { guardarAjuste, leerAjuste } from './ajustes';
import { anotarAcceso } from './auth';
import { avisar } from './avisos';
import { cerrarMeses } from './cierre';
import { borrarArchivos, pasarAR2 } from './fotos';
import type { Env } from './tipos';
import { ahora } from './util';

export const BORRADO = 'Cliente borrado';
export const leerBorrado = async (db: D1Database): Promise<AjustesBorrado> => {
  const a = await leerAjuste<AjustesBorrado>(db, 'borrado', BORRADO_INICIAL);
  return { ...a, plazos: { ...BORRADO_INICIAL.plazos, ...a.plazos } };
};

// Un auto entregado hace más del plazo. «No borrar» lo protege; si se devolvió y volvió a la venta, ya no está entregado.
const AUTO = "c.delivered_at IS NOT NULL AND c.delivered_at < ?1 AND c.status = 'vendido' AND c.keep_files = 0";
/** Cada foto que toca borrar: id, de qué es, cuánto ocupa y si está en R2. */
const FOTOS: Record<Exclude<Plazo, 'clientes'>, { tabla: string; sql: string }[]> = {
  autos: [
    { tabla: 'photos', sql: `SELECT p.id, c.id AS de, p.size + p.mini_size AS bytes, p.r2 FROM photos p JOIN cars c ON c.id = p.car_id WHERE ${AUTO} AND p.id IS NOT c.cover_photo_id` },
    { tabla: 'plate_photos', sql: `SELECT p.id, c.id AS de, p.size AS bytes, p.r2 FROM plate_photos p JOIN cars c ON c.id = p.car_id WHERE ${AUTO} AND c.plates IS NOT NULL` },
  ],
  golpes: [{ tabla: 'damage_photos', sql: 'SELECT p.id, d.id AS de, p.size AS bytes, p.r2 FROM damage_photos p JOIN damages d ON d.id = p.damage_id JOIN cars c ON c.id = d.car_id WHERE d.fixed_at < ?1 AND c.keep_files = 0' }],
  avaluos: [{ tabla: 'appraisal_photos', sql: "SELECT p.id, v.id AS de, p.size AS bytes, p.r2 FROM appraisal_photos p JOIN appraisals v ON v.id = p.appraisal_id WHERE v.status = 'rechazado' AND v.closed_at < ?1" }],
};
// La portada se queda, pero en chico
const PORTADA = `FROM photos p JOIN cars c ON c.id = p.car_id WHERE ${AUTO} AND p.id = c.cover_photo_id AND p.only_mini = 0 AND p.mini_size > 0`;

const CLIENTES: { tabla: string; donde: string; poner: string }[] = [
  { tabla: 'leads', donde: "stage != 'ganado' AND updated_at < ?1 AND (next_on IS NULL OR next_on < substr(?1, 1, 10))", poner: 'client_phone = NULL, phone_key = NULL, want = NULL, want_key = NULL' },
  { tabla: 'appointments', donde: "status != 'en_prueba' AND starts_at < ?1", poner: 'client_phone = NULL, notes = NULL, result = NULL' },
  { tabla: 'quotes', donde: 'created_at < ?1', poner: 'client_phone = NULL' },
  { tabla: 'appraisals', donde: "status = 'rechazado' AND closed_at < ?1", poner: 'client_phone = NULL, plates = NULL, vin = NULL, notes = NULL, close_notes = NULL' },
];

const limite = (dias: number, desde: number) => new Date(desde - dias * 86_400_000).toISOString();

/** Qué toca borrar según los plazos, contando desde `desde`. */
export async function porBorrar(db: D1Database, a: AjustesBorrado, desde = Date.now()): Promise<GrupoBorrar[]> {
  const grupos: GrupoBorrar[] = [];
  for (const { clave } of PLAZOS) {
    const t = limite(a.plazos[clave], desde);
    if (clave === 'clientes') {
      const f = await db.batch<{ n: number }>(CLIENTES.map((x) => db.prepare(`SELECT COUNT(*) AS n FROM ${x.tabla} WHERE client_name != '${BORRADO}' AND ${x.donde}`).bind(t)));
      const n = f.reduce((s, x) => s + (x.results[0]?.n ?? 0), 0);
      grupos.push({ clave, n, de: n, bytes: 0 });
      continue;
    }
    const f = await db.prepare(`SELECT COUNT(*) AS n, COUNT(DISTINCT de) AS de, COALESCE(SUM(bytes), 0) AS bytes FROM (${FOTOS[clave].map((x) => x.sql).join(' UNION ALL ')})`).bind(t).first<{ n: number; de: number; bytes: number }>();
    grupos.push({ clave, ...f! });
  }
  return grupos;
}

/** Borra lo que toca. Devuelve lo que se borró. Lo que quede (mucho de una vez) sale en la siguiente vuelta. */
export async function borrarVencido(env: Env, a: AjustesBorrado, desde: number, quien: string | null) {
  const db = env.DB;
  // Primero la hoja del mes; después se borra
  await cerrarMeses(db);
  let fotos = 0;
  let bytes = 0;
  for (const clave of ['autos', 'golpes', 'avaluos'] as const) {
    const t = limite(a.plazos[clave], desde);
    for (const { tabla, sql } of FOTOS[clave]) {
      const { results } = await db.prepare(`${sql} LIMIT 900`).bind(t).all<{ id: string; de: string; bytes: number; r2: number }>();
      if (!results.length) continue;
      const ids = JSON.stringify(results.map((x) => x.id));
      // Se vuelve a revisar al borrar: alguien pudo marcar «No borrar» en este momento
      const { results: idos } = await db.prepare(`DELETE FROM ${tabla} WHERE id IN (SELECT value FROM json_each(?2)) AND id IN (SELECT id FROM (${sql})) RETURNING id`).bind(t, ids).all<{ id: string }>();
      const fuera = new Set(idos.map((x) => x.id));
      const suyos = results.filter((x) => fuera.has(x.id));
      fotos += suyos.length;
      bytes += suyos.reduce((s, x) => s + x.bytes, 0);
      await borrarArchivos(env, suyos.filter((x) => x.r2).map((x) => x.id));
    }
    if (clave !== 'autos') continue;
    const { results: enR2 } = await db.prepare(`UPDATE photos SET only_mini = 1, size = mini_size, mini_size = 0 WHERE r2 = 1 AND id IN (SELECT p.id ${PORTADA} LIMIT 900) RETURNING id`).bind(t).all<{ id: string }>();
    await borrarArchivos(env, enR2.map((x) => x.id), { mini: false });
    await db.prepare(`UPDATE photos SET only_mini = 1, size = mini_size, data = mini, mini = NULL, mini_size = 0 WHERE r2 = 0 AND id IN (SELECT p.id ${PORTADA} LIMIT 900)`).bind(t).run();
  }
  const t = limite(a.plazos.clientes, desde);
  // Las notas primero: se buscan por el nombre que se va a quitar
  const lead = CLIENTES[0].donde.replace(/\b(stage|updated_at|next_on)\b/g, 'l.$1');
  const r = await db.batch([
    db.prepare(`DELETE FROM lead_notes WHERE lead_id IN (SELECT l.id FROM leads l WHERE l.client_name != '${BORRADO}' AND ${lead})`).bind(t),
    db.prepare(`DELETE FROM notices WHERE created_at < ?1`).bind(t),
    ...CLIENTES.map((x) => db.prepare(`UPDATE ${x.tabla} SET client_name = '${BORRADO}', ${x.poner} WHERE client_name != '${BORRADO}' AND ${x.donde}`).bind(t)),
  ]);
  const clientes = r.slice(2).reduce((s, x) => s + x.meta.changes, 0);
  if (fotos || clientes) {
    await anotarAcceso(db, quien, 'borro', `${quien ? 'Borró' : 'La app borró sola'} lo que ya cumplió su plazo: ${fotos} fotos (${(bytes / 1_048_576).toFixed(1)} MB) y los datos de ${clientes} registros de clientes.`).run();
  }
  return { fotos, clientes, bytes };
}

/** Lo que corre solo: la hoja del mes, el borrado (si está encendido) y la limpieza de siempre. */
export async function mantenimiento(env: Env, o: { ejemplo?: boolean } = {}) {
  const db = env.DB;
  await pasarAR2(env);
  const u = await leerAjuste<{ at: string }>(db, 'mantenimiento', { at: '' });
  // Lo demás, cada hora
  if (u.at && Date.now() - Date.parse(u.at) < 3_600_000) return;
  await guardarAjuste(db, 'mantenimiento', { at: ahora() }, null).run();
  await cerrarMeses(db, o);
  await db.prepare('DELETE FROM access_log WHERE created_at < ?').bind(limite(365, Date.now())).run();
  const a = await leerBorrado(db);
  if (!a.auto) return;
  const total = (g: GrupoBorrar[], k: (x: GrupoBorrar) => boolean) => g.filter(k).reduce((s, x) => s + x.n, 0);
  if (!a.aviso_at) {
    const g = await porBorrar(db, a);
    const [fotos, clientes] = [total(g, (x) => x.clave !== 'clientes'), total(g, (x) => x.clave === 'clientes')];
    if (!fotos && !clientes) return;
    await guardarAjuste(db, 'borrado', { ...a, aviso_at: ahora() }, null).run();
    const { results } = await db.prepare("SELECT id FROM users WHERE status = 'activo' AND role = 'director'").all<{ id: string }>();
    await avisar({ env }, results.map((x) => x.id), {
      kind: 'cuentas',
      title: `En ${DIAS_AVISO_BORRADO} días se borran ${fotos} fotos y ${clientes} datos de clientes`,
      body: 'Ya cumplieron su plazo. Si alguno hace falta, marca su auto como «No borrar».',
      link: '/datos?ver=fotos',
    });
  } else if (Date.now() - Date.parse(a.aviso_at) >= DIAS_AVISO_BORRADO * 86_400_000) {
    // Solo lo que ya había cumplido su plazo cuando se avisó
    const r = await borrarVencido(env, a, Date.parse(a.aviso_at), null);
    if (r.fotos < 900) await guardarAjuste(db, 'borrado', { ...a, aviso_at: null }, null).run();
  }
}
