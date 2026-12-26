// Qué agencias, líneas y datos de clientes alcanza a ver cada persona.
import { administraPersonal, alcanceTotal } from '../shared/roles';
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
