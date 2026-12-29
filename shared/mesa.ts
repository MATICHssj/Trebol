// El panel de trabajo: qué ve cada puesto al entrar. Lo usan el servidor y la pantalla.
import type { EtapaCliente, Prospecto } from './clientes';
import { administraPersonal, type Actor } from './roles';
import type { Avaluo, Cita } from './tipos';

export type TipoMesa = 'ventas' | 'avaluos' | 'patio' | 'vigilancia' | 'gerencia';

export function tipoMesa(u: Actor): TipoMesa {
  if (administraPersonal(u)) return 'gerencia';
  if (u.permissions.includes('carros.vender')) return 'ventas';
  if (u.permissions.includes('carros.agregar')) return 'avaluos';
  if (!u.permissions.includes('carros.mover') && u.permissions.includes('caseta.revisar')) return 'vigilancia';
  return 'patio';
}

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
  citas_hoy: number;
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
  cifras: { inventario: number; apartados: number; por_entregar: number; lentos: number; clientes: number; atrasados: number; por_valuar: number; sin_registro: number };
  embudo: { etapa: EtapaCliente; n: number }[] | null;
  equipo: PersonaMesa[];
  lentos: (AutoMesa & { dias: number })[];
  citas: Cita[] | null;
  /** Solo si tiene más de una agencia a su cargo */
  agencias: { id: string; name: string; ventas: number | null; inventario: number; atrasados: number }[];
}
export type Mesa = MesaVentas | MesaAvaluos | MesaPatio | MesaGerencia | { tipo: 'vigilancia' };
