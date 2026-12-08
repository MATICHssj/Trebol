// Reglas de los traslados. Las usa el servidor para decidir y la pantalla para explicar.
import type { Permiso } from './permisos';

export interface Quien {
  id: string;
  agency_id: string | null;
  permissions: Permiso[];
}

export interface DatosTraslado {
  to_agency_id: string;
  to_agency_name: string;
  driver_id: string | null;
  started_by_id: string | null;
}

/** null = puede confirmar la llegada; texto = por qué no. */
export function motivoNoConfirmar(u: Quien, t: DatosTraslado): string | null {
  const p = u.permissions;
  if (!p.includes('carros.mover')) return 'No tienes permiso para mover carros.';
  // Doble verificación: quien entrega no confirma su propia entrega.
  if (t.driver_id === u.id && !p.includes('usuarios.gestionar')) {
    return `Tú lo llevas: la llegada la confirma quien lo recibe en ${t.to_agency_name}.`;
  }
  if (u.agency_id === t.to_agency_id || p.includes('carros.confirmar_todas')) return null;
  return `Solo alguien de ${t.to_agency_name} (o con permiso para confirmar en cualquier agencia) puede confirmar la llegada.`;
}

/** null = puede cancelar el traslado; texto = por qué no. */
export function motivoNoCancelar(u: Quien, t: DatosTraslado): string | null {
  const p = u.permissions;
  if (!p.includes('carros.mover')) return 'No tienes permiso para mover carros.';
  if (t.started_by_id === u.id || t.driver_id === u.id) return null;
  if (p.includes('carros.confirmar_todas') || p.includes('usuarios.gestionar')) return null;
  return 'Solo quien registró la salida, quien lo lleva o un administrador puede cancelar el traslado.';
}

/** Horas a partir de las cuales un traslado se marca como demorado. */
export const HORAS_DEMORA = 24;
