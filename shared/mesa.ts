// El panel de trabajo: qué ve cada puesto al entrar. Lo usan el servidor y la pantalla.
import type { Prospecto } from './clientes';
import { administraPersonal, type Actor } from './roles';
import type { Avaluo, Cita, OrdenTaller } from './tipos';

export type TipoMesa = 'ventas' | 'avaluos' | 'patio' | 'preparacion' | 'taller' | 'vigilancia' | 'gerencia';

export function tipoMesa(u: Actor): TipoMesa {
  if (administraPersonal(u)) return 'gerencia';
  if (u.permissions.includes('carros.vender')) return 'ventas';
  if (u.permissions.includes('carros.agregar')) return 'avaluos';
  if (!u.permissions.includes('carros.mover')) {
    if (u.permissions.includes('taller.trabajar')) return 'taller';
    if (u.permissions.includes('autos.preparar')) return 'preparacion';
  }
  if (!u.permissions.includes('carros.mover') && u.permissions.includes('caseta.revisar')) return 'vigilancia';
  return 'patio';
}

/** Mueve los autos de una etapa de preparación a otra. Los asesores solo consultan cuándo estarán listos. */
export const preparaAutos = (u: Actor) =>
  u.permissions.includes('autos.preparar') || u.permissions.includes('carros.editar') || (u.permissions.includes('carros.mover') && tipoMesa(u) !== 'ventas');

export interface MesVenta {
  mes: string;
  n: number;
  monto: number;
}
export interface AutoMesa {
  id: string;
  label: string;
  color: string | null;
  plates: string | null;
  cover: string | null;
  agency_name: string | null;
  /** Lo que importa de ese auto en esa lista: cliente, chofer, taller… */
  nota: string | null;
  /** Fecha o momento que importa: vence, salió, prometido… */
  cuando: string | null;
}
export interface PasoMesa extends AutoMesa {
  stage: string;
  dias: number;
  tarde: boolean;
}

export interface MesaVentas {
  tipo: 'ventas';
  /** Solo lo que vendió la persona: nunca lo de la agencia */
  ventas: { mes: number; meta: number | null; meses: MesVenta[] };
  clientes: Prospecto[] | null;
  citas: Cita[] | null;
  apartados: AutoMesa[];
  entregas: (AutoMesa & { listos: number; de: number })[];
  cotizaciones: { id: string; client_name: string; car_label: string; price: number; months: number; monthly: number | null; valid_until: string }[] | null;
  avaluos: Avaluo[] | null;
}
export interface MesaAvaluos {
  tipo: 'avaluos';
  cola: Avaluo[] | null;
  mes: { ofrecidos: number; aceptados: number; altas: number };
  preparacion: PasoMesa[] | null;
  taller: AutoMesa[] | null;
}
export interface MesaPatio {
  tipo: 'patio';
  llevo: AutoMesa[];
  llegan: AutoMesa[];
  mandar: AutoMesa[] | null;
  llaves: AutoMesa[];
  preparacion: PasoMesa[] | null;
  conteo: { cuando: string; faltaron: number } | null;
}
/** Lavado y preparación: los autos de su agencia y en qué etapa va cada uno */
export interface MesaPreparacion {
  tipo: 'preparacion';
  autos: (PasoMesa & { spot: string | null })[];
  listos_7: number;
}
export interface MesaTaller {
  tipo: 'taller';
  ordenes: OrdenTaller[];
  /** Vienen en camino y todavía no tienen orden */
  llegan: AutoMesa[];
  terminadas_30: number;
}
/** Un auto vendido este mes. Sin precio: solo qué fue y quién lo vendió */
export interface AutoVendido {
  id: string;
  label: string;
  condition: string;
  agency_name: string | null;
  seller_id: string;
  seller_name: string;
  seller_area: string | null;
  sold_at: string;
}
export interface ResumenAgencia {
  id: string;
  name: string;
  ventas: number | null;
  nuevos: number;
  seminuevos: number;
  monto: number;
  meta: number;
  inventario: number;
  apartados: number;
  lentos: number;
  preparacion: number;
  taller: number;
  sin_registro: number;
}
export interface PersonaMesa {
  id: string;
  name: string;
  role: string;
  puesto: string;
  area: string | null;
  agency_name: string | null;
  ventas: number | null;
  meta: number | null;
  puede_meta: boolean;
  clientes: number;
  atrasados: number;
  apartados: number;
  /** Lo que vendió este mes en la línea del gerente */
  vendidos: AutoVendido[];
  avaluos: number;
  traslados: number;
  salidas: number;
  ultima: string | null;
}
export interface MesaGerencia {
  tipo: 'gerencia';
  alcance: { todas: boolean; linea: string | null; agencias: { id: string; name: string }[] };
  /** null si no tiene el permiso del reporte de ventas */
  ventas: { mes: number; monto: number; meta: number; otros: number; meses: MesVenta[] } | null;
  cifras: { inventario: number; apartados: number; por_entregar: number; lentos: number; por_valuar: number; sin_registro: number };
  equipo: PersonaMesa[];
  /** Vendidos por alguien de la otra línea: uno de seminuevos que vendió un nuevo, o al revés */
  cruzadas: AutoVendido[];
  /** Solo si tiene más de una agencia a su cargo */
  agencias: ResumenAgencia[];
}
export type Mesa = MesaVentas | MesaAvaluos | MesaPatio | MesaPreparacion | MesaTaller | MesaGerencia | { tipo: 'vigilancia' };
