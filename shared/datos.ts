// Cuánto se guardan las fotos y los datos de clientes, y la hoja de cada mes.
import type { ReglaComision } from './comisiones';
import type { Venta } from './tipos';

export type Plazo = 'autos' | 'golpes' | 'avaluos' | 'clientes';
export interface AjustesBorrado {
  /** Días que se guarda cada cosa */
  plazos: Record<Plazo, number>;
  /** Borrar solo, avisando 7 días antes */
  auto: boolean;
  /** Cuándo se avisó del siguiente borrado */
  aviso_at: string | null;
}
export const BORRADO_INICIAL: AjustesBorrado = { plazos: { autos: 90, golpes: 365, avaluos: 60, clientes: 365 }, auto: false, aviso_at: null };
export const DIAS_AVISO_BORRADO = 7;
export const PLAZOS: { clave: Plazo; nombre: string; desde: string; queda: string; min: number }[] = [
  { clave: 'autos', nombre: 'Fotos de autos entregados', desde: 'después de entregarlo', queda: 'Queda la portada en chico y las placas escritas', min: 30 },
  { clave: 'golpes', nombre: 'Fotos de golpes', desde: 'después de repararlo', queda: 'Queda qué pasó y quién lo traía', min: 30 },
  { clave: 'avaluos', nombre: 'Fotos de avalúos que no se compraron', desde: 'después de cerrarlo', queda: 'Queda el auto y la oferta', min: 15 },
  { clave: 'clientes', nombre: 'Nombre y teléfono de clientes', desde: 'sin contacto', queda: 'Queda cuántos fueron. Las ventas no se tocan', min: 90 },
];
export const DIAS_PLAZO = [15, 30, 60, 90, 180, 365, 730, 1825];
export const nombreDias = (d: number) => (d >= 365 && d % 365 === 0 ? `${d / 365} ${d === 365 ? 'año' : 'años'}` : `${d} días`);

export interface GrupoBorrar {
  clave: Plazo;
  /** Fotos o personas */
  n: number;
  /** De cuántos autos, golpes o avalúos */
  de: number;
  bytes: number;
}
export interface EspacioFotos {
  grupos: { nombre: string; n: number; bytes: number }[];
  /** Autos entregados en los últimos 90 días */
  entregados_90: number;
  /** Autos que siguen en el inventario */
  inventario: number;
  en_archivos: boolean;
  borrado: AjustesBorrado;
  por_borrar: GrupoBorrar[];
  puede_borrar: boolean;
}

export type VentaCierre = Omit<Venta, 'client'>;
export interface CierreMes {
  mes: string;
  hecho_at: string;
  agencias: { id: string; name: string }[];
  ventas: VentaCierre[];
  reglas: ReglaComision[];
  /** null: el mes se cerró tarde y ya no se sabe cómo estaba el inventario */
  inventario: { id: string; label: string; version: string | null; color: string | null; condition: string; stock_number: string | null; plates: string | null; agency_id: string | null; agency_name: string | null; status: string; price: number | null; dias: number }[] | null;
  taller: { agency_id: string | null; condition: string; label: string; taller: string; work: string; costo: number | null; status: string; abierta: string; cerrada: string | null }[];
  ve_costos?: boolean;
}

/** Verificación en dos pasos: a quién se le exige. */
export type QuienDosPasos = 'nadie' | 'gerencia' | 'todos';
export const DOS_PASOS: { valor: QuienDosPasos; nombre: string }[] = [
  { valor: 'nadie', nombre: 'Quien quiera' },
  { valor: 'gerencia', nombre: 'Gerentes' },
  { valor: 'todos', nombre: 'Todos' },
];
export interface SesionAbierta {
  id: string;
  device: string | null;
  created_at: string;
  last_seen_at: string;
  actual: boolean;
  user_id?: string;
  name?: string;
}
