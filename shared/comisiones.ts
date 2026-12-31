// Cuánto le toca a cada quien por lo que vendió. Las reglas las pone el gerente en el reporte de ventas.
export type TipoComision = 'precio' | 'ganancia' | 'fijo';
export const TIPOS_COMISION: { valor: TipoComision; nombre: string }[] = [
  { valor: 'precio', nombre: '% del precio' },
  { valor: 'ganancia', nombre: '% de la ganancia' },
  { valor: 'fijo', nombre: 'Fijo por auto' },
];
export interface ReglaComision {
  agency_id: string;
  condition: string;
  /** '' = para todos los de la agencia */
  seller_id: string;
  seller_name?: string | null;
  kind: TipoComision;
  value: number;
  bonus_cars: number | null;
  bonus_amount: number | null;
}
interface VentaComision {
  id: string;
  agency_id: string | null;
  condition: string;
  seller_id: string | null;
  sold_price: number | null;
  cost: number | null;
  gastos: number | null;
}

/** La regla de esa venta: la de la persona si tiene una; si no, la de la agencia donde era el auto. */
export const reglaDe = (reglas: ReglaComision[], v: Pick<VentaComision, 'agency_id' | 'condition' | 'seller_id'>) => {
  const suyas = reglas.filter((r) => r.agency_id === v.agency_id && r.condition === v.condition);
  return suyas.find((r) => r.seller_id && r.seller_id === v.seller_id) ?? suyas.find((r) => !r.seller_id) ?? null;
};

/** null = falta la regla, quién vendió, el precio o el costo. */
export function comisionDe(reglas: ReglaComision[], v: VentaComision): number | null {
  const r = v.seller_id ? reglaDe(reglas, v) : null;
  if (!r) return null;
  if (r.kind === 'fijo') return Math.round(r.value);
  if (v.sold_price === null || (r.kind === 'ganancia' && v.cost === null)) return null;
  const base = r.kind === 'precio' ? v.sold_price : v.sold_price - v.cost! - (v.gastos ?? 0);
  return Math.max(0, Math.round((base * r.value) / 100));
}

/** Bonos por persona: cada mes, agencia y línea en que llegó a los autos que pide su regla. */
export function bonosDe<V extends VentaComision>(reglas: ReglaComision[], ventas: V[], mesDe: (v: V) => string): Map<string, number> {
  const grupos = new Map<string, { r: ReglaComision; quien: string; n: number }>();
  for (const v of ventas) {
    const r = v.seller_id ? reglaDe(reglas, v) : null;
    if (!r?.bonus_cars || !r.bonus_amount) continue;
    const k = `${v.seller_id}|${mesDe(v)}|${v.agency_id}|${v.condition}`;
    const g = grupos.get(k) ?? { r, quien: v.seller_id!, n: 0 };
    g.n++;
    grupos.set(k, g);
  }
  const total = new Map<string, number>();
  for (const g of grupos.values()) if (g.n >= g.r.bonus_cars!) total.set(g.quien, (total.get(g.quien) ?? 0) + g.r.bonus_amount!);
  return total;
}

/** Lo que se puede quitar del reporte. */
export const PARTES_REPORTE = [
  { clave: 'meses', nombre: 'Gráfica por mes' },
  { clave: 'agencias', nombre: 'Por agencia' },
  { clave: 'asesores', nombre: 'Por asesor' },
  { clave: 'comisiones', nombre: 'Comisiones' },
  { clave: 'autos', nombre: 'Auto por auto' },
  { clave: 'c_agencia', nombre: 'Columna Agencia' },
  { clave: 'c_cliente', nombre: 'Columna Cliente' },
  { clave: 'c_ganancia', nombre: 'Columna Ganancia' },
  { clave: 'c_comision', nombre: 'Columna Comisión' },
  { clave: 'c_dias', nombre: 'Columna Días' },
];
