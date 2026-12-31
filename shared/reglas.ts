// Reglas de los traslados. Las usa el servidor para decidir y la pantalla para explicar.
import type { TipoUbicacion } from './mapas';
import type { Permiso } from './permisos';

export interface Quien {
  id: string;
  agency_id: string | null;
  /** Todas las agencias a las que pertenece */
  agencias?: string[];
  permissions: Permiso[];
  /** Línea: 'nuevo', 'seminuevo' o null (las dos) */
  area?: string | null;
}

export interface DatosTraslado {
  to_agency_id: string;
  to_agency_name: string;
  /** Tipo del destino: en talleres y otros lugares externos no hay personal del grupo que reciba. */
  to_agency_kind?: TipoUbicacion;
  driver_id: string | null;
  started_by_id: string | null;
}

/** null = puede confirmar la llegada; texto = por qué no. */
export function motivoNoConfirmar(u: Quien, t: DatosTraslado): string | null {
  const p = u.permissions;
  // Quien trabaja en el taller recibe lo que llega ahí
  if (p.includes('taller.trabajar') && t.to_agency_kind === 'taller' && u.agencias?.includes(t.to_agency_id)) return null;
  if (!p.includes('carros.mover')) return 'No tienes permiso para mover carros.';
  const externo = t.to_agency_kind === 'taller' || t.to_agency_kind === 'otro';
  if (externo) {
    // En un taller externo nadie del grupo recibe: confirma quien lo dejó, quien registró la salida o un encargado.
    if (t.driver_id === u.id || t.started_by_id === u.id || p.includes('carros.confirmar_todas') || p.includes('usuarios.gestionar')) return null;
    return `La entrega en ${t.to_agency_name} la confirma quien llevó el carro, quien registró la salida o un encargado.`;
  }
  // Doble verificación: quien entrega no confirma su propia entrega.
  if (t.driver_id === u.id && !p.includes('usuarios.gestionar')) {
    return `Tú lo llevas: la llegada la confirma quien lo recibe en ${t.to_agency_name}.`;
  }
  if (u.agency_id === t.to_agency_id || u.agencias?.includes(t.to_agency_id) || p.includes('carros.confirmar_todas')) return null;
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

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** ¿La agencia vende de todas las marcas? Sin marca fija, o un lote de seminuevos o multimarca. */
export function agenciaMultimarca(a: { brand?: string | null }): boolean {
  const m = sinAcentos(a.brand ?? '');
  return !m || m.startsWith('seminuevo') || m.startsWith('multimarca');
}

/**
 * Grupos con agencias de varias marcas: un auto nuevo solo puede ser de (pertenecer a) una agencia de su marca. Un Toyota
 * nuevo no se traspasa a una agencia Kia; sí puede ir ahí de visita (exhibición, prueba de manejo) sin traspaso.
 * Los seminuevos y las agencias sin marca fija no tienen esta regla. null = puede; texto = por qué no.
 */
export function motivoNoMarca(carro: { condition: string; brand: string | null }, agencia: { name: string; brand?: string | null }): string | null {
  if (carro.condition !== 'nuevo' || !carro.brand || agenciaMultimarca(agencia)) return null;
  if (sinAcentos(carro.brand) === sinAcentos(agencia.brand!)) return null;
  return `Un ${carro.brand} nuevo no puede ser de ${agencia.name}, que vende ${agencia.brand}. Los nuevos son de una agencia de su marca; para llevarlo ahí de visita (exhibición o prueba de manejo), registra la salida sin traspaso.`;
}

/** Horas a partir de las cuales un traslado se marca como demorado. */
export const HORAS_DEMORA = 24;

/**
 * Línea de cada persona: quien es de nuevos (o de seminuevos) solo da de alta, edita, quita y publica carros de su línea.
 * null = puede hacerlo; texto = por qué no.
 */
export function motivoNoLinea(u: { area?: string | null }, condicion: string, accion = 'cambiar'): string | null {
  if (!u.area || u.area === condicion) return null;
  const suya = u.area === 'nuevo' ? 'nuevos' : 'seminuevos';
  const otra = condicion === 'nuevo' ? 'nuevos' : 'seminuevos';
  return `Tu puesto es de ${suya}: no puedes ${accion} ${otra}. Lo hace su gerente, el gerente de la agencia o alguien de más arriba.`;
}

/**
 * Cambiar el estado de un carro. Apartar, vender o liberar lo puede hacer quien tiene «Apartar y vender», en cualquier línea
 * (un asesor de nuevos puede vender un seminuevo). Marcarlo en taller, o cambiarlo sin ese permiso, es de quien edita carros de esa línea.
 * null = puede; texto = por qué no.
 */
export function motivoNoEstado(u: Quien, carro: { condition: string; status: string }, nuevo: string): string | null {
  const p = u.permissions;
  const venta = nuevo === 'apartado' || nuevo === 'vendido' || (nuevo === 'disponible' && (carro.status === 'apartado' || carro.status === 'vendido'));
  if (venta && p.includes('carros.vender')) return null;
  if (p.includes('carros.editar')) return motivoNoLinea(u, carro.condition, 'cambiar el estado de');
  if (venta) return 'No tienes permiso para apartar ni vender. Pídeselo a tu gerente.';
  return 'Solo quien edita carros puede cambiar este estado.';
}

/** ¿Agrega autos al inventario? Los valuadores y los gerentes, con su permiso; los asesores, por vender. */
export const agregaAutos = (permisos: readonly string[]) => permisos.includes('carros.agregar') || permisos.includes('carros.vender');

/**
 * Dar de alta un auto. Con «Agregar carros», los de su línea en cualquier agencia. Un asesor, nuevos o seminuevos (también recibe
 * autos a cuenta), pero solo en sus agencias. null = puede; texto = por qué no.
 */
export function motivoNoAlta(u: Quien & { agencias: string[] }, carro: { condition: string; agency_id: string | null; home_agency_id: string | null }): string | null {
  if (u.permissions.includes('carros.agregar')) return motivoNoLinea(u, carro.condition, 'dar de alta');
  if (!agregaAutos(u.permissions)) return 'Los autos los agregan los asesores, los valuadores y los gerentes.';
  return [carro.agency_id, carro.home_agency_id].every((a) => a && u.agencias.includes(a)) ? null : 'Solo agregas autos a tu agencia.';
}

/** Subirle fotos a un auto. null = puede; texto = por qué no. */
export function motivoNoFotos(u: Quien, carro: { condition: string; created_by_id: string | null }): string | null {
  if (u.permissions.includes('carros.editar') || u.permissions.includes('carros.agregar')) return motivoNoLinea(u, carro.condition, 'cambiar fotos de');
  return u.permissions.includes('carros.vender') && carro.created_by_id === u.id ? null : 'No tienes permiso para agregar fotos a este auto.';
}

/** Por qué no puede poner o cambiar el precio; null si puede. Un asesor, solo en autos de sus agencias. */
export function motivoNoPrecio(u: Quien & { role?: string | null; agencias: string[] }, carro: { condition: string; status: string; agency_id: string | null; home_agency_id: string | null }): string | null {
  if (carro.status === 'vendido') return 'Ya está vendido: su precio no se cambia.';
  const p = u.permissions;
  const linea = motivoNoLinea(u, carro.condition, 'cambiar el precio de');
  if ((p.includes('carros.editar') || p.includes('carros.agregar')) && !linea) return null;
  if (p.includes('carros.vender')) return [carro.agency_id, carro.home_agency_id].some((a) => a && u.agencias.includes(a)) ? null : 'Solo le pones precio a los autos de tu agencia.';
  return linea ?? 'El precio lo ponen los asesores, los valuadores y los gerentes.';
}
