// Qué agencias, líneas y datos de clientes alcanza a ver cada persona.
import { administraPersonal, alcanceTotal } from '../shared/roles';
import type { Carro } from '../shared/tipos';
import type { UsuarioSesion } from './tipos';

/** Agencias que la persona ve como "suyas": todas si su alcance es todo el grupo. */
export async function misAgencias(db: D1Database, u: UsuarioSesion): Promise<string[]> {
  if (alcanceTotal(u) || u.permissions.includes('carros.confirmar_todas')) {
    const { results } = await db.prepare("SELECT id FROM agencies WHERE active = 1 AND kind IN ('agencia', 'bodega')").all<{ id: string }>();
    return results.map((r) => r.id);
  }
  return u.agencias;
}

/** Quien vende o es gerente ve los datos de los clientes (nombre, teléfono, citas, cotizaciones y entrega). */
export const veClientes = (u: UsuarioSesion) => u.permissions.includes('carros.vender') || administraPersonal(u);

/** Desde las 00:00 de la Ciudad de México (UTC−6) de una fecha AAAA-MM-DD. */
export function inicioDia(d: string, masDias = 0): string {
  const t = Date.parse(`${d}T06:00:00.000Z`);
  return new Date((Number.isFinite(t) ? t : 0) + masDias * 86_400_000).toISOString();
}

/** Agencias que administra. A diferencia de misAgencias, confirmar llegadas en todas no lo vuelve gerente de todas. */
export async function aCargo(db: D1Database, u: UsuarioSesion): Promise<string[]> {
  if (!alcanceTotal(u)) return u.agencias;
  // También las que ya se quitaron: lo que vendieron sigue contando
  const { results } = await db.prepare("SELECT id FROM agencies WHERE kind IN ('agencia', 'bodega')").all<{ id: string }>();
  return results.map((r) => r.id);
}

/**
 * Lo vendido solo lo ve quien lo vendió, y los gerentes lo de su línea y sus agencias. Un asesor no sabe cuánto vende la agencia.
 */
export function veVenta(u: UsuarioSesion, c: { home_agency_id: string | null; condition: string; sold_by: string | null; reserved_by: string | null; status: string }): boolean {
  if (c.status === 'vendido' ? c.sold_by === u.id : c.reserved_by === u.id) return true;
  if (!u.permissions.includes('ventas.reporte')) return false;
  return alcanceTotal(u) || (u.agencias.includes(c.home_agency_id ?? '') && (!u.area || u.area === c.condition));
}

/** Quita de un auto con quién se vendió o apartó, para qué cliente y en cuánto, si no le toca verlo. */
export function sinVenta<T extends Carro>(u: UsuarioSesion, c: T): T {
  return veVenta(u, c) ? c : { ...c, sold_price: null, sold_by: null, sold_by_name: null, reserved_for: null };
}

/** Los movimientos de venta y entrega nombran al cliente: quien no lo atiende solo ve que pasó algo. */
export function eventoSinVenta<T extends { type: string; message: string; user_id?: unknown }>(u: UsuarioSesion, ve: boolean, e: T): T {
  if (ve || e.user_id === u.id) return e;
  if (e.type === 'venta') return { ...e, message: 'Registró un apartado o una venta.' };
  return e.type === 'entrega' ? { ...e, message: 'Avanzó la entrega.' } : e;
}

/** Condición SQL: autos entregados que le toca ver (los que siguen en la agencia los ven todos). */
export function filtroEntregados(u: UsuarioSesion): { sql: string; params: unknown[] } {
  const ventas = u.permissions.includes('ventas.reporte');
  if (ventas && alcanceTotal(u)) return { sql: '1 = 1', params: [] };
  const o = ['c.delivered_at IS NULL', 'c.sold_by = ?'];
  const params: unknown[] = [u.id];
  if (ventas) {
    o.push(`(c.home_agency_id IN (SELECT value FROM json_each(?))${u.area ? ' AND c.condition = ?' : ''})`);
    params.push(JSON.stringify(u.agencias), ...(u.area ? [u.area] : []));
  }
  // En la caseta hay que reconocer un auto recién entregado
  if (u.permissions.includes('caseta.revisar')) {
    o.push('c.delivered_at >= ?');
    params.push(new Date(Date.now() - 3 * 86_400_000).toISOString());
  }
  return { sql: `(${o.join(' OR ')})`, params };
}
