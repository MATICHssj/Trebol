// Lo que le toca a cada quien hoy en la operación: guardia, citas, pruebas de manejo, entregas, avalúos, taller, papeles y llaves.
import { DIAS_AVISO_PAPEL, hora12, MINUTOS_PRUEBA } from '../../shared/operacion';
import { administraPersonal } from '../../shared/roles';
import type { Pendiente } from '../../shared/tipos';
import { inicioDia, veClientes } from '../alcance';
import type { UsuarioSesion } from '../tipos';
import { haceTexto, hoyMexico } from '../util';
import { puedeValuar } from './avaluos';
import { etiqueta } from './carros';

type Fila = { id: string; brand: string; model: string; year: number | null } & Record<string, string | null>;
const HORA = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' });

export async function pendientesOperacion(db: D1Database, u: UsuarioSesion, mias: string[], linea: string | null, items: Pendiente[]) {
  const hoy = hoyMexico();
  const lugares = JSON.stringify(mias);
  const fl = linea ? ' AND c.condition = ?' : '';
  const pl = linea ? [linea] : [];
  const nada = db.prepare('SELECT 1 WHERE 0');
  const clientes = veClientes(u);
  const jefe = administraPersonal(u);
  const edita = u.permissions.includes('carros.editar');
  const valua = puedeValuar(u);

  const [guardias, pruebas, citas, entregas, avaluos, ordenes, papeles, llaves, clientesHoy, pedidos] = (
    await db.batch<Fila>([
      db
        .prepare(
          `SELECT g.id, g.day, g.starts, g.ends, g.user_id, g.swap_to, a.name AS agencia, u.name AS quien FROM guards g JOIN agencies a ON a.id = g.agency_id JOIN users u ON u.id = g.user_id
            WHERE (g.user_id = ?1 AND g.day = ?2) OR (g.swap_to = ?1 AND g.day >= ?2) ORDER BY g.day`,
        )
        .bind(u.id, hoy),
      db
        .prepare(
          `SELECT p.id, p.car_id, p.seller_id, p.out_at, s.name AS asesor, c.brand, c.model, c.year FROM appointments p JOIN cars c ON c.id = p.car_id JOIN users s ON s.id = p.seller_id
            WHERE p.status = 'en_prueba' AND (p.seller_id = ? ${jefe ? 'OR p.agency_id IN (SELECT value FROM json_each(?))' : ''})`,
        )
        .bind(u.id, ...(jefe ? [lugares] : [])),
      clientes
        ? db
            .prepare(
              `SELECT p.id, p.kind, p.client_name, p.starts_at, c.brand, c.model, c.year FROM appointments p LEFT JOIN cars c ON c.id = p.car_id
                WHERE p.seller_id = ? AND p.status = 'agendada' AND p.starts_at < ? ORDER BY p.starts_at LIMIT 20`,
            )
            .bind(u.id, inicioDia(hoy, 1))
        : nada,
      clientes
        ? db
            .prepare(
              `SELECT c.id, c.brand, c.model, c.year, c.reserved_for, d.scheduled_on FROM cars c LEFT JOIN deliveries d ON d.car_id = c.id
                WHERE c.deleted_at IS NULL AND c.status = 'vendido' AND c.delivered_at IS NULL
                  AND (c.sold_by = ? ${jefe ? `OR (c.home_agency_id IN (SELECT value FROM json_each(?))${fl})` : ''})
                ORDER BY (d.scheduled_on IS NULL), d.scheduled_on LIMIT 100`,
            )
            .bind(u.id, ...(jefe ? [lugares, ...pl] : []))
        : nada,
      valua || clientes
        ? db
            .prepare(
              `SELECT v.id, v.brand, v.model, v.year, v.status, v.client_name, v.created_by FROM appraisals v
                WHERE (v.status = 'revision' AND ? AND v.agency_id IN (SELECT value FROM json_each(?))) OR (v.status = 'ofrecido' AND v.created_by = ?) ORDER BY v.created_at LIMIT 50`,
            )
            .bind(valua ? 1 : 0, lugares, u.id)
        : nada,
      edita
        ? db
            .prepare(
              `SELECT o.id, o.car_id, o.promised_on, c.brand, c.model, c.year FROM work_orders o JOIN cars c ON c.id = o.car_id AND c.deleted_at IS NULL
                WHERE o.status = 'abierta' AND o.promised_on < ? AND (o.created_by = ? OR (c.home_agency_id IN (SELECT value FROM json_each(?))${fl})) LIMIT 50`,
            )
            .bind(hoy, u.id, lugares, ...pl)
        : nada,
      edita
        ? db
            .prepare(
              `SELECT p.car_id AS id, p.expires_on, c.brand, c.model, c.year FROM car_papers p JOIN cars c ON c.id = p.car_id AND c.deleted_at IS NULL AND c.status != 'vendido'
                WHERE p.status = 'si' AND p.expires_on <= date(?, ?) AND c.home_agency_id IN (SELECT value FROM json_each(?))${fl} GROUP BY p.car_id ORDER BY p.expires_on LIMIT 100`,
            )
            .bind(hoy, `+${DIAS_AVISO_PAPEL} days`, lugares, ...pl)
        : nada,
      db
        .prepare(
          `SELECT c.id, c.brand, c.model, c.year, c.key_at FROM cars c
            WHERE c.key_holder_id = ? AND c.deleted_at IS NULL AND c.transit_id IS NULL AND NOT EXISTS (SELECT 1 FROM appointments p WHERE p.car_id = c.id AND p.status = 'en_prueba')
            ORDER BY c.key_at LIMIT 100`,
        )
        .bind(u.id),
      clientes ? db.prepare('SELECT l.id, l.client_name, l.next_on FROM leads l WHERE l.seller_id = ? AND l.closed_at IS NULL AND l.next_on <= ? ORDER BY l.next_on LIMIT 100').bind(u.id, hoy) : nada,
      u.permissions.includes('reportes.resolver')
        ? db
            .prepare(
              `SELECT s.id, s.car_id, a.name AS agencia, c.brand, c.model, c.year FROM car_requests s JOIN cars c ON c.id = s.car_id JOIN agencies a ON a.id = s.to_agency_id
                WHERE s.status = 'pendiente' AND s.from_agency_id IN (SELECT value FROM json_each(?))${fl} ORDER BY s.created_at LIMIT 50`,
            )
            .bind(lugares, ...pl)
        : nada,
    ])
  ).map((r) => r.results);

  const ahorita = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' });
  for (const g of guardias) {
    if (g.day === hoy && g.ends! <= ahorita) continue; // ya pasó
    if (g.swap_to === u.id) {
      items.push({
        clave: `cubrir-${g.id}`, nivel: 'urgente', icono: 'guardia', n: 1, enlace: `/guardias?dia=${g.day}`,
        titulo: `${g.quien} te pide que cubras su guardia`,
        detalle: `${g.agencia}, el ${g.day!.slice(8)}/${g.day!.slice(5, 7)} de ${hora12(g.starts!)} a ${hora12(g.ends!)} Acéptala o di que no puedes.`,
      });
    } else {
      items.push({
        clave: `guardia-${g.id}`, nivel: 'atencion', icono: 'guardia', n: 1, enlace: `/guardias?dia=${g.day}`,
        titulo: `Hoy te quedas de guardia, de ${hora12(g.starts!)} a ${hora12(g.ends!)}`,
        detalle: `${g.agencia}. Si no puedes, pídele a un compañero que la cubra.`,
      });
    }
  }
  for (const p of pruebas) {
    const larga = Date.now() - Date.parse(p.out_at!) > MINUTOS_PRUEBA * 60_000;
    if (p.seller_id !== u.id && !larga) continue;
    items.push({
      clave: `prueba-${p.id}`, nivel: larga ? 'urgente' : 'atencion', icono: 'prueba', n: 1, enlace: `/carros/${p.car_id}`,
      titulo: p.seller_id === u.id ? `Andas en prueba de manejo con el ${etiqueta(p)}` : `El ${etiqueta(p)} no regresa de la prueba de manejo`,
      detalle: `Salió ${haceTexto(p.out_at!)}${p.seller_id === u.id ? '. Registra su regreso al volver.' : ` con ${p.asesor}. Llámale para saber dónde anda.`}`,
    });
  }
  if (citas.length) {
    const pasada = citas.filter((p) => Date.parse(p.starts_at!) < Date.now() - 3_600_000);
    const c = citas[0];
    items.push({
      clave: 'citas', nivel: pasada.length ? 'urgente' : 'atencion', icono: 'cita', n: citas.length, enlace: `/citas${pasada.length ? '?ver=pendientes' : ''}`,
      titulo: citas.length === 1 ? `${pasada.length ? 'Tenías' : 'Tienes'} cita con ${c.client_name} a las ${HORA.format(new Date(c.starts_at!))}` : `Tienes ${citas.length} citas por atender`,
      detalle: pasada.length
        ? 'Registra qué pasó: si vino, si no llegó o si la cambiaron.'
        : citas.length === 1
          ? c.brand
            ? `${c.kind === 'prueba' ? 'Prueba de manejo del' : 'Viene a ver el'} ${etiqueta(c)}.`
            : 'Visita a la agencia.'
          : `La primera es con ${c.client_name} a las ${HORA.format(new Date(c.starts_at!))}.`,
    });
  }
  if (entregas.length) {
    const tarde = entregas.filter((e) => e.scheduled_on && e.scheduled_on <= hoy);
    const e = tarde[0] ?? entregas[0];
    const una = entregas.length === 1;
    items.push({
      clave: 'entregas', nivel: tarde.length ? 'urgente' : 'atencion', icono: 'entrega', n: entregas.length,
      enlace: una ? `/carros/${e.id}` : '/buscar?estado=por_entregar',
      titulo: una
        ? tarde.length
          ? `${e.scheduled_on === hoy ? 'Hoy se entrega' : 'Ya se debía entregar'} el ${etiqueta(e)}`
          : `Falta entregar el ${etiqueta(e)}`
        : `${entregas.length} autos vendidos por entregar`,
      detalle: una ? `${e.reserved_for ? `A ${e.reserved_for}. ` : ''}Revisa lo que falta y que firme de recibido.` : tarde.length ? `${tarde.length === 1 ? '1 se entrega' : `${tarde.length} se entregan`} hoy o ya se pasó la fecha.` : 'Revisa qué le falta a cada uno.',
    });
  }
  const revisar = avaluos.filter((v) => v.status === 'revision');
  if (revisar.length) {
    items.push({
      clave: 'avaluos', nivel: 'urgente', icono: 'avaluo', n: revisar.length, enlace: revisar.length === 1 ? `/avaluos/${revisar[0].id}` : '/avaluos',
      titulo: revisar.length === 1 ? `Falta valuar el ${etiqueta(revisar[0])}` : `${revisar.length} autos por valuar`,
      detalle: revisar.length === 1 ? `Es de ${revisar[0].client_name} y lo quiere dejar a cuenta.` : 'Los clientes esperan saber cuánto se les ofrece.',
    });
  }
  for (const v of avaluos.filter((x) => x.status === 'ofrecido').slice(0, 3)) {
    items.push({
      clave: `oferta-${v.id}`, nivel: 'atencion', icono: 'avaluo', n: 1, enlace: `/avaluos/${v.id}`,
      titulo: `Ya hay oferta por el ${etiqueta(v)}`, detalle: `Dile a ${v.client_name} cuánto se le ofrece y registra si acepta.`,
    });
  }
  if (clientesHoy.length) {
    const tarde = clientesHoy.filter((l) => l.next_on! < hoy).length;
    items.push({
      clave: 'prospectos', nivel: tarde ? 'urgente' : 'atencion', icono: 'cliente', n: clientesHoy.length, enlace: clientesHoy.length === 1 ? `/prospectos/${clientesHoy[0].id}` : '/prospectos',
      titulo: clientesHoy.length === 1 ? `Toca buscar a ${clientesHoy[0].client_name}` : `Toca buscar a ${clientesHoy.length} clientes`,
      detalle: tarde ? `${tarde === clientesHoy.length ? 'Ya' : `${tarde} ya`} se pasó la fecha. Llama y anota qué te dijeron.` : 'Llama y anota qué te dijeron.',
    });
  }
  if (pedidos.length) {
    items.push({
      clave: 'solicitudes', nivel: 'urgente', icono: 'solicitud', n: pedidos.length, enlace: '/solicitudes',
      titulo: pedidos.length === 1 ? `${pedidos[0].agencia} pide el ${etiqueta(pedidos[0])}` : `Otras agencias piden ${pedidos.length} autos`,
      detalle: 'Di si los pueden mandar.',
    });
  }
  if (ordenes.length) {
    items.push({
      clave: 'taller', nivel: 'urgente', icono: 'taller', n: ordenes.length, enlace: ordenes.length === 1 ? `/carros/${ordenes[0].car_id}` : '/taller',
      titulo: ordenes.length === 1 ? `El taller va tarde con el ${etiqueta(ordenes[0])}` : `${ordenes.length} autos ya debían salir del taller`,
      detalle: 'Llama al taller y cambia la fecha, o ciérrala si ya quedó.',
    });
  }
  if (papeles.length) {
    const vencidos = papeles.filter((p) => p.expires_on! < hoy).length;
    items.push({
      clave: 'papeles', nivel: vencidos ? 'atencion' : 'info', icono: 'papeles', n: papeles.length, enlace: papeles.length === 1 ? `/carros/${papeles[0].id}` : '/papeles',
      titulo: papeles.length === 1 ? `Un papel del ${etiqueta(papeles[0])} ${vencidos ? 'ya venció' : 'está por vencer'}` : `${papeles.length} autos con papeles vencidos o por vencer`,
      detalle: 'Renuévalo antes de que se venda para no atrasar la entrega.',
    });
  }
  if (llaves.length) {
    items.push({
      clave: 'llaves', nivel: 'info', icono: 'llaves', n: llaves.length, enlace: llaves.length === 1 ? `/carros/${llaves[0].id}` : '/llaves?de=mias',
      titulo: llaves.length === 1 ? `Tienes las llaves del ${etiqueta(llaves[0])}` : `Tienes las llaves de ${llaves.length} autos`,
      detalle: 'Si ya las regresaste, anota dónde quedaron.',
    });
  }
}
