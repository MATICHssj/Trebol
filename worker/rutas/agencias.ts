import { Hono } from 'hono';
import { esEnlaceCorto, esTipoUbicacion, leerEnlaceMapa, puntoValido } from '../../shared/mapas';
import { motivoNoMarca } from '../../shared/reglas';
import { alcanceTotal } from '../../shared/roles';
import { exigir, requiereSesion } from '../auth';
import { avisar } from '../avisos';
import type { App } from '../tipos';
import { ahora, error, hoyMexico, nuevoId, texto } from '../util';

// "Agencias" en la base; en la app se llaman ubicaciones: agencias, talleres, bodegas u otros lugares.
export const agencias = new Hono<App>();
agencias.use('*', requiereSesion);

agencias.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, a.kind, a.brand, a.address, a.phone, a.notes, a.lat, a.lng, a.maps_url, a.active,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status != 'vendido') AS carros,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status = 'disponible') AS disponibles,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status = 'taller') AS en_taller,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status != 'vendido' AND x.condition = 'nuevo') AS nuevos,
            (SELECT COUNT(*) FROM cars x WHERE x.agency_id = a.id AND x.deleted_at IS NULL AND x.transit_id IS NULL AND x.status != 'vendido' AND x.condition = 'seminuevo') AS seminuevos,
            (SELECT COUNT(*) FROM movements m JOIN cars x ON x.id = m.car_id
              WHERE m.to_agency_id = a.id AND m.status = 'transito' AND x.deleted_at IS NULL) AS llegando
       FROM agencies a
      ORDER BY a.active DESC, CASE a.kind WHEN 'agencia' THEN 0 WHEN 'bodega' THEN 1 WHEN 'taller' THEN 2 ELSE 3 END, a.name`,
  ).all();
  return c.json(results);
});

function camposUbicacion(b: Record<string, unknown>) {
  const name = texto(b.name, 120);
  if (!name) error(400, 'Escribe el nombre del lugar');
  const kind = b.kind === undefined ? 'agencia' : b.kind;
  if (!esTipoUbicacion(kind)) error(400, 'Tipo de lugar inválido');
  let lat: number | null = b.lat === null || b.lat === undefined || b.lat === '' ? null : Number(b.lat);
  let lng: number | null = b.lng === null || b.lng === undefined || b.lng === '' ? null : Number(b.lng);
  if (lat !== null || lng !== null) {
    if (!puntoValido(lat, lng)) error(400, 'La ubicación en el mapa no es válida');
    lat = Math.round(lat * 1e6) / 1e6;
    lng = Math.round(lng! * 1e6) / 1e6;
  }
  const maps = texto(b.maps_url, 1000);
  if (maps && !/^https:\/\//i.test(maps)) error(400, 'El enlace del mapa debe empezar con https://');
  // La marca solo aplica a agencias (los talleres y las bodegas reciben de todas)
  const brand = kind === 'agencia' ? texto(b.brand, 40) : null;
  return { name, kind, brand, lat, lng, maps_url: maps, address: texto(b.address, 300), phone: texto(b.phone, 40), notes: texto(b.notes, 1000) };
}

const parecido = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Dos lugares en uso no se pueden llamar igual: nadie sabría a cuál mandar el auto. */
async function exigirNombreLibre(db: D1Database, nombre: string, menos: string | null) {
  const { results } = await db.prepare('SELECT id, name FROM agencies WHERE active = 1').all<{ id: string; name: string }>();
  const otro = results.find((a) => a.id !== menos && parecido(a.name) === parecido(nombre));
  if (otro) error(409, `Ya hay un lugar que se llama ${otro.name}. Ponle otro nombre para que nadie los confunda.`);
}

/** Deja constancia en el registro de lo que se le hizo a un lugar. */
function eventoLugar(db: D1Database, agencyId: string, nombre: string, actor: string, mensaje: string) {
  return db
    .prepare('INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(nuevoId(), agencyId, nombre, actor, mensaje, ahora());
}

const NOMBRE_TIPO: Record<string, string> = { agencia: 'agencia', bodega: 'bodega', taller: 'taller', otro: 'lugar' };
const CON_ARTICULO: Record<string, string> = { agencia: 'la agencia', bodega: 'la bodega', taller: 'el taller', otro: 'el lugar' };

/** Qué tiene un lugar: lo que impide quitarlo y si tiene historial. */
async function usoDe(db: D1Database, id: string) {
  const u = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM cars WHERE agency_id = ?1 AND deleted_at IS NULL AND transit_id IS NULL AND delivered_at IS NULL) AS aqui,
         (SELECT COUNT(*) FROM cars WHERE home_agency_id = ?1 AND deleted_at IS NULL AND status != 'vendido' AND (agency_id IS NOT ?1 OR transit_id IS NOT NULL)) AS suyos_fuera,
         (SELECT COUNT(*) FROM movements WHERE to_agency_id = ?1 AND status = 'transito') AS llegando,
         (SELECT COUNT(*) FROM user_agencies ua JOIN users us ON us.id = ua.user_id WHERE ua.agency_id = ?1 AND us.status IN ('activo', 'pendiente')) AS personas,
         (SELECT COUNT(*) FROM cars WHERE agency_id = ?1 AND deleted_at IS NULL AND transit_id IS NOT NULL) AS saliendo,
         (SELECT COUNT(*) FROM appointments p JOIN cars x ON x.id = p.car_id WHERE p.status = 'en_prueba' AND (p.agency_id = ?1 OR x.agency_id = ?1)) AS pruebas,
         (SELECT COUNT(*) FROM movements WHERE from_agency_id = ?1 OR to_agency_id = ?1) AS traslados,
         (SELECT COUNT(*) FROM cars WHERE agency_id = ?1 OR home_agency_id = ?1 OR seen_agency_id = ?1) AS carros_historial,
         (SELECT COUNT(*) FROM reports WHERE agency_id = ?1) AS avisos,
         (SELECT COUNT(*) FROM counts WHERE agency_id = ?1) AS conteos,
         (SELECT COUNT(*) FROM users WHERE agency_id = ?1) AS principal_de,
         (SELECT COUNT(*) FROM work_orders WHERE agency_id = ?1) AS ordenes,
         (SELECT COUNT(*) FROM work_orders WHERE agency_id = ?1 AND status = 'abierta') AS ordenes_abiertas,
         (SELECT COUNT(*) FROM appointments WHERE agency_id = ?1) + (SELECT COUNT(*) FROM appraisals WHERE agency_id = ?1)
           + (SELECT COUNT(*) FROM guards WHERE agency_id = ?1) AS agenda`,
    )
    .bind(id)
    .first<Record<string, number>>();
  const n = (k: string) => Number(u?.[k] ?? 0);
  return {
    aqui: n('aqui'),
    suyos_fuera: n('suyos_fuera'),
    llegando: n('llegando'),
    saliendo: n('saliendo'),
    pruebas: n('pruebas'),
    personas: n('personas'),
    ordenes_abiertas: n('ordenes_abiertas'),
    historial: n('traslados') + n('carros_historial') + n('avisos') + n('conteos') + n('principal_de') + n('personas') + n('ordenes') + n('agenda') > 0,
  };
}

/** Por qué no se puede desactivar (null = sí se puede). */
function motivoNoDesactivar(nombre: string, u: Awaited<ReturnType<typeof usoDe>>): string | null {
  const falta: string[] = [];
  if (u.aqui) falta.push(`${u.aqui} ${u.aqui === 1 ? 'carro está' : 'carros están'} ahí (muévelos a otro lugar)`);
  if (u.llegando) falta.push(`${u.llegando} ${u.llegando === 1 ? 'carro va' : 'carros van'} en camino hacia ahí (confirma o cancela esos traslados)`);
  if (u.suyos_fuera) falta.push(`${u.suyos_fuera} ${u.suyos_fuera === 1 ? 'carro es' : 'carros son'} de ${nombre} aunque estén en otro lado (cámbiales la agencia responsable)`);
  if (u.ordenes_abiertas) falta.push(`${u.ordenes_abiertas} ${u.ordenes_abiertas === 1 ? 'orden de taller sigue abierta' : 'órdenes de taller siguen abiertas'} (ciérralas en Taller)`);
  if (u.personas) falta.push(`${u.personas} ${u.personas === 1 ? 'persona está asignada' : 'personas están asignadas'} (pásalas a otra agencia en Personal)`);
  return falta.length ? `Antes de quitar ${nombre}: ${falta.join('; ')}.` : null;
}

/** Lo que hay que terminar antes de cerrar un lugar, aunque lo demás se pase a otro (null = nada). */
function motivoNoCerrar(u: Awaited<ReturnType<typeof usoDe>>): string | null {
  const falta: string[] = [];
  const camino = u.llegando + u.saliendo;
  if (camino) falta.push(`${camino} ${camino === 1 ? 'carro va' : 'carros van'} en camino (confirma o cancela esos traslados)`);
  if (u.pruebas) falta.push(`${u.pruebas} ${u.pruebas === 1 ? 'carro anda' : 'carros andan'} en prueba de manejo (espera a que regresen)`);
  if (u.ordenes_abiertas) falta.push(`${u.ordenes_abiertas} ${u.ordenes_abiertas === 1 ? 'orden de taller sigue abierta' : 'órdenes de taller siguen abiertas'} (ciérralas en Taller)`);
  return falta.length ? `Primero hay que terminar esto: ${falta.join('; ')}.` : null;
}

agencias.get('/:id/uso', async (c) => {
  exigir(c, 'agencias.gestionar');
  const a = await c.env.DB.prepare('SELECT id, name, active FROM agencies WHERE id = ?').bind(c.req.param('id')).first<{ id: string; name: string; active: number }>();
  if (!a) error(404, 'No existe ese lugar');
  const u = await usoDe(c.env.DB, a.id);
  return c.json({ ...u, motivo_no_desactivar: motivoNoDesactivar(a.name, u), motivo_no_cerrar: motivoNoCerrar(u) });
});

agencias.post('/', async (c) => {
  exigir(c, 'agencias.gestionar');
  const f = camposUbicacion(await c.req.json<Record<string, unknown>>());
  await exigirNombreLibre(c.env.DB, f.name, null);
  const id = nuevoId(8);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO agencies (id, name, kind, brand, address, phone, notes, lat, lng, maps_url, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    ).bind(id, f.name, f.kind, f.brand, f.address, f.phone, f.notes, f.lat, f.lng, f.maps_url, ahora()),
    eventoLugar(c.env.DB, id, f.name, c.var.user.id, `Dio de alta ${CON_ARTICULO[f.kind]} ${f.name}${f.lat !== null ? ' y lo puso en el mapa' : ' (todavía sin ubicación en el mapa)'}.`),
  ]);
  return c.json({ id }, 201);
});

agencias.put('/:id', async (c) => {
  exigir(c, 'agencias.gestionar');
  const id = c.req.param('id');
  const db = c.env.DB;
  const antes = await db
    .prepare('SELECT id, name, kind, brand, address, phone, notes, lat, lng, maps_url, active FROM agencies WHERE id = ?')
    .bind(id)
    .first<{ name: string; kind: string; brand: string | null; address: string | null; phone: string | null; notes: string | null; lat: number | null; lng: number | null; maps_url: string | null; active: number }>();
  if (!antes) error(404, 'No existe ese lugar');
  const b = await c.req.json<Record<string, unknown>>();
  const f = camposUbicacion(b);
  const activa = b.active === undefined ? antes.active : b.active === false || b.active === 0 ? 0 : 1;
  if (!activa && antes.active) {
    const m = motivoNoDesactivar(antes.name, await usoDe(db, id));
    if (m) error(409, m);
  }
  if (activa && (!antes.active || parecido(f.name) !== parecido(antes.name))) await exigirNombreLibre(db, f.name, id);
  const cambios: string[] = [];
  if (f.name !== antes.name) cambios.push(`nombre «${antes.name}» → «${f.name}»`);
  if (f.kind !== antes.kind) cambios.push(`tipo ${NOMBRE_TIPO[antes.kind]} → ${NOMBRE_TIPO[f.kind]}`);
  if ((f.brand ?? null) !== (antes.brand ?? null)) cambios.push(`marca ${antes.brand ?? 'sin marca'} → ${f.brand ?? 'sin marca'}`);
  if ((f.address ?? null) !== antes.address) cambios.push('dirección');
  if ((f.phone ?? null) !== antes.phone) cambios.push('teléfono');
  if ((f.notes ?? null) !== antes.notes) cambios.push('notas');
  if (f.lat !== antes.lat || f.lng !== antes.lng) cambios.push(f.lat === null ? 'quitó su ubicación del mapa' : antes.lat === null ? 'lo puso en el mapa' : 'movió su ubicación en el mapa');
  const mensajes: string[] = [];
  if (cambios.length) mensajes.push(`Editó ${f.name}: ${cambios.join(', ')}.`);
  if (activa !== antes.active) mensajes.push(activa ? `Reactivó ${f.name}: vuelve a aparecer para mover carros.` : `Desactivó ${f.name}: ya no aparece para mover carros; su historial se conserva.`);
  if (!mensajes.length) return c.json({ ok: true, sinCambios: true });
  await db.batch([
    db
      .prepare(`UPDATE agencies SET name = ?, kind = ?, brand = ?, address = ?, phone = ?, notes = ?, lat = ?, lng = ?, maps_url = ?, active = ? WHERE id = ?`)
      .bind(f.name, f.kind, f.brand, f.address, f.phone, f.notes, f.lat, f.lng, f.maps_url, activa, id),
    ...mensajes.map((m) => eventoLugar(db, id, f.name, c.var.user.id, m)),
  ]);
  return c.json({ ok: true });
});

/** Desactivar o reactivar un lugar sin tocar sus datos. */
agencias.post('/:id/activa', async (c) => {
  exigir(c, 'agencias.gestionar');
  const db = c.env.DB;
  const id = c.req.param('id');
  const a = await db.prepare('SELECT name, active FROM agencies WHERE id = ?').bind(id).first<{ name: string; active: number }>();
  if (!a) error(404, 'No existe ese lugar');
  const b = await c.req.json<Record<string, unknown>>();
  const activa = b.active === true ? 1 : 0;
  if (activa === a.active) return c.json({ ok: true, sinCambios: true });
  if (activa) await exigirNombreLibre(db, a.name, id);
  else {
    const m = motivoNoDesactivar(a.name, await usoDe(db, id));
    if (m) error(409, m);
  }
  await db.batch([
    db.prepare('UPDATE agencies SET active = ? WHERE id = ?').bind(activa, id),
    eventoLugar(db, id, a.name, c.var.user.id, activa ? `Reactivó ${a.name}: vuelve a aparecer para mover carros.` : `Desactivó ${a.name}: ya no aparece para mover carros; su historial se conserva.`),
  ]);
  return c.json({ ok: true });
});

/**
 * Quitar un lugar que todavía tiene autos o personal: todo pasa a otro lugar de una vez y este queda desactivado, con su historial.
 * Pasan los autos, la gente y lo pendiente (citas, seguimiento de clientes, avalúos y guardias). Se hace todo o nada.
 */
agencias.post('/:id/cerrar', async (c) => {
  exigir(c, 'agencias.gestionar');
  const db = c.env.DB;
  const yo = c.var.user;
  if (!alcanceTotal(yo)) error(403, 'Pasar a todo el personal de una agencia a otra lo hace Dirección o la gerencia general.');
  const id = c.req.param('id');
  const b = await c.req.json<Record<string, unknown>>();
  type L = { id: string; name: string; kind: string; brand: string | null; active: number };
  const leer = (x: string | null) => db.prepare('SELECT id, name, kind, brand, active FROM agencies WHERE id = ?').bind(x).first<L>();
  const a = await leer(id);
  if (!a) error(404, 'No existe ese lugar');
  if (!a.active) error(409, `${a.name} ya está quitado.`);
  const d = await leer(texto(b.destino, 40));
  if (!d || !d.active || d.id === a.id || (d.kind !== 'agencia' && d.kind !== 'bodega')) error(400, 'Elige a qué agencia o bodega pasa todo');
  const u = await usoDe(db, id);
  const m = motivoNoCerrar(u);
  if (m) error(409, m);
  // Quien cierra confirma que los autos ya están allá: la app nunca debe decir que un auto está donde no está
  if (u.aqui && b.ya_estan !== true) error(400, `Confirma que los carros ya están en ${d.name}.`);
  const { results: marcas } = await db
    .prepare("SELECT DISTINCT brand FROM cars WHERE home_agency_id = ? AND deleted_at IS NULL AND delivered_at IS NULL AND condition = 'nuevo'")
    .bind(id)
    .all<{ brand: string | null }>();
  const otraMarca = marcas.find((x) => motivoNoMarca({ condition: 'nuevo', brand: x.brand }, d));
  if (otraMarca) error(409, `${a.name} tiene autos ${otraMarca.brand} nuevos y ${d.name} vende ${d.brand}. Elige una agencia de la misma marca, o pasa antes esos autos.`);
  const { results: gente } = await db
    .prepare("SELECT ua.user_id AS id FROM user_agencies ua JOIN users us ON us.id = ua.user_id WHERE ua.agency_id = ? AND us.status IN ('activo', 'pendiente')")
    .bind(id)
    .all<{ id: string }>();

  const t = ahora();
  const hoy = hoyMexico();
  const s = (sql: string, ...p: unknown[]) => db.prepare(sql).bind(...p);
  const NUEVO_ID = 'lower(hex(randomblob(8)))';
  const resumen = [
    u.aqui && `${u.aqui} ${u.aqui === 1 ? 'carro' : 'carros'}`,
    u.personas && `${u.personas} ${u.personas === 1 ? 'persona' : 'personas'}`,
  ].filter(Boolean).join(' y ');
  try {
    await db.batch([
      // Si mientras tanto alguien sacó o mandó un auto, el mensaje queda vacío, la base lo rechaza y no se cambia nada
      s(
        `INSERT INTO agency_events (id, agency_id, agency_name, actor_id, message, created_at)
         SELECT ?2, ?1, ?3, ?4, CASE WHEN EXISTS (SELECT 1 FROM movements WHERE status = 'transito' AND (to_agency_id = ?1 OR from_agency_id = ?1))
                       OR EXISTS (SELECT 1 FROM appointments p JOIN cars x ON x.id = p.car_id WHERE p.status = 'en_prueba' AND (p.agency_id = ?1 OR x.agency_id = ?1))
                       OR EXISTS (SELECT 1 FROM work_orders WHERE agency_id = ?1 AND status = 'abierta')
                       OR NOT EXISTS (SELECT 1 FROM agencies WHERE id = ?1 AND active = 1)
                       OR NOT EXISTS (SELECT 1 FROM agencies WHERE id = ?7 AND active = 1)
                       OR (SELECT COUNT(*) FROM cars WHERE agency_id = ?1 AND deleted_at IS NULL AND transit_id IS NULL AND delivered_at IS NULL) != ?8
                     THEN NULL ELSE ?5 END, ?6`,
        id, nuevoId(), a.name, yo.id, `Quitó ${a.name}${resumen ? ` y pasó ${resumen}` : ' y pasó sus pendientes'} a ${d.name}. Su historial se conserva.`, t, d.id, u.aqui,
      ),
      // Autos: queda el traslado en la bitácora y en la historia de cada uno
      s(
        `INSERT INTO movements (id, car_id, from_agency_id, to_agency_id, driver_name, status, notes, started_by, started_at, closed_by, closed_at, transfer)
         SELECT ${NUEVO_ID}, id, ?1, ?2, 'Cierre de la agencia', 'entregado', ?3, ?4, ?5, ?4, ?5, CASE WHEN home_agency_id = ?1 THEN 1 ELSE 0 END
           FROM cars WHERE agency_id = ?1 AND deleted_at IS NULL AND delivered_at IS NULL`,
        id, d.id, `Se cerró ${a.name}`, yo.id, t,
      ),
      s(
        `INSERT INTO car_events (id, car_id, user_id, type, message, created_at)
         SELECT ${NUEVO_ID}, id, ?2, 'traspaso', ?3 || CASE WHEN agency_id = ?1 THEN ?4 ELSE '' END || CASE WHEN home_agency_id = ?1 THEN ?5 ELSE '' END, ?6
           FROM cars WHERE (agency_id = ?1 OR home_agency_id = ?1) AND deleted_at IS NULL AND delivered_at IS NULL`,
        id, yo.id, `Se cerró ${a.name}.`, ` El carro pasó a ${d.name}.`, ` Ahora es de ${d.name}.`, t,
      ),
      s(
        `UPDATE cars SET agency_id = ?2, spot = NULL, key_place = NULL, key_at = ?3, seen_at = ?3, seen_by = ?4, seen_agency_id = ?2, updated_at = ?3
          WHERE agency_id = ?1 AND deleted_at IS NULL AND delivered_at IS NULL`,
        id, d.id, t, yo.id,
      ),
      s('UPDATE cars SET home_agency_id = ?2, updated_at = ?3 WHERE home_agency_id = ?1 AND deleted_at IS NULL AND delivered_at IS NULL', id, d.id, t),
      // Personal
      s(
        `INSERT INTO user_events (id, user_id, actor_id, message, created_at)
         SELECT ${NUEVO_ID}, user_id, ?2, ?3, ?4 FROM user_agencies WHERE agency_id = ?1`,
        id, yo.id, `Pasó de ${a.name} a ${d.name}, porque se cerró.`, t,
      ),
      s('INSERT OR IGNORE INTO user_agencies (user_id, agency_id) SELECT user_id, ?2 FROM user_agencies WHERE agency_id = ?1', id, d.id),
      s('DELETE FROM user_agencies WHERE agency_id = ?', id),
      s('UPDATE users SET agency_id = ?2 WHERE agency_id = ?1', id, d.id),
      // Lo que sigue pendiente. Lo ya hecho se queda con su agencia, para que los reportes no cambien
      s("UPDATE appointments SET agency_id = ?2, updated_at = ?3 WHERE agency_id = ?1 AND status = 'agendada'", id, d.id, t),
      s('UPDATE leads SET agency_id = ?2 WHERE agency_id = ?1 AND closed_at IS NULL', id, d.id),
      s("UPDATE appraisals SET agency_id = ?2, updated_at = ?3 WHERE agency_id = ?1 AND status IN ('revision', 'ofrecido')", id, d.id, t),
      s('UPDATE guards SET agency_id = ?2 WHERE agency_id = ?1 AND day >= ?3', id, d.id, hoy),
      s('UPDATE damages SET agency_id = ?2 WHERE agency_id = ?1 AND fixed_at IS NULL', id, d.id),
      s("UPDATE car_requests SET status = 'cancelada' WHERE (from_agency_id = ?1 OR to_agency_id = ?1) AND status IN ('pendiente', 'aceptada')", id),
      s('UPDATE agencies SET active = 0 WHERE id = ?', id),
    ]);
  } catch (e) {
    if (/NOT NULL constraint failed: agency_events\.message/i.test(String((e as Error)?.message ?? e))) error(409, 'Algo cambió mientras lo cerrabas (un traslado, una prueba de manejo o el inventario). No se guardó nada: revisa y vuelve a intentar.');
    throw e;
  }
  await avisar(c, gente.map((x) => x.id).filter((x) => x !== yo.id), {
    kind: 'cuentas',
    title: `Ahora estás en ${d.name}`,
    body: `Se cerró ${a.name}. Los autos, las citas y las guardias que seguían pendientes también pasaron.`,
    link: '/',
  });
  return c.json({ ok: true, carros: u.aqui, personas: u.personas });
});

/** Eliminar para siempre: solo un lugar que nunca se usó (por ejemplo, uno que se dio de alta por error). */
agencias.delete('/:id', async (c) => {
  exigir(c, 'agencias.gestionar');
  const db = c.env.DB;
  const id = c.req.param('id');
  const a = await db.prepare('SELECT name FROM agencies WHERE id = ?').bind(id).first<{ name: string }>();
  if (!a) error(404, 'No existe ese lugar');
  const u = await usoDe(db, id);
  if (u.historial) error(409, `${a.name} tiene historial (carros, traslados, personal o conteos). Desactívalo: dejará de aparecer pero su historial se conserva.`);
  await db.batch([db.prepare('DELETE FROM agencies WHERE id = ?').bind(id), eventoLugar(db, id, a.name, c.var.user.id, `Eliminó ${a.name} (no tenía historial).`)]);
  return c.json({ ok: true });
});

/** Lee un enlace de Google Maps (también los cortos maps.app.goo.gl) y devuelve sus coordenadas. */
agencias.post('/leer-enlace', async (c) => {
  const { url } = await c.req.json<{ url?: string }>();
  const texto = String(url ?? '').trim();
  if (!texto) error(400, 'Pega un enlace de Google Maps');
  let punto = leerEnlaceMapa(texto);
  let final = texto;
  if (!punto && esEnlaceCorto(texto)) {
    // Los enlaces cortos redirigen a la dirección completa, que trae las coordenadas.
    for (let i = 0; i < 4 && !punto; i++) {
      let r: Response;
      try {
        r = await fetch(final, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (InventarioAgencias)' } });
      } catch {
        error(400, 'No se pudo abrir ese enlace. Copia la dirección completa desde el navegador o marca el punto en el mapa.');
      }
      const destino = r.headers.get('Location');
      if (!destino) break;
      final = new URL(destino, final).toString();
      punto = leerEnlaceMapa(final);
    }
  }
  if (!punto) {
    error(400, 'Ese enlace no trae coordenadas. En Google Maps toca el lugar, luego «Compartir» y copia el enlace, o marca el punto en el mapa.');
  }
  return c.json({ ...punto, url: final.startsWith('https://') ? final : null });
});

/** Busca una dirección (OpenStreetMap / Nominatim). Uso ocasional al registrar ubicaciones. */
agencias.get('/buscar-direccion', async (c) => {
  exigir(c, 'agencias.gestionar');
  const q = texto(c.req.query('q'), 200);
  if (!q || q.length < 3) return c.json([]);
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=mx&limit=6&accept-language=es&q=${encodeURIComponent(q)}`;
  let r: Response;
  try {
    r = await fetch(url, { headers: { 'User-Agent': 'InventarioAgencias/0.1' } });
  } catch {
    error(400, 'No se pudo buscar la dirección. Intenta pegando un enlace de Google Maps.');
  }
  if (!r.ok) error(400, 'El buscador de direcciones no respondió. Intenta pegando un enlace de Google Maps.');
  const datos = (await r.json()) as { display_name: string; lat: string; lon: string }[];
  return c.json(datos.map((d) => ({ nombre: d.display_name, lat: Number(d.lat), lng: Number(d.lon) })));
});
