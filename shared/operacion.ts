// Listas y cálculos de la operación diaria: papeles, gastos, entrega, avalúo y crédito. Los usan el servidor y la app.
// Sin imports de código para que los datos de ejemplo (scripts/seed.ts) también puedan usarlo desde Node.

const DIA = 86_400_000;

// ---------------------------------------------------------------------------
// Papeles del auto

export type EstadoPapel = 'si' | 'falta' | 'tramite' | 'no_aplica';
export interface TipoPapel {
  clave: string;
  nombre: string;
  /** Tiene fecha de vencimiento */
  vence?: boolean;
  /** También se pide en autos nuevos (sin placas todavía) */
  nuevos?: boolean;
}
export const PAPELES: TipoPapel[] = [
  { clave: 'factura', nombre: 'Factura', nuevos: true },
  { clave: 'circulacion', nombre: 'Tarjeta de circulación', vence: true },
  { clave: 'tenencia', nombre: 'Tenencia o refrendo', vence: true },
  { clave: 'verificacion', nombre: 'Verificación', vence: true },
  { clave: 'llave2', nombre: 'Segunda llave', nuevos: true },
];
export const ESTADOS_PAPEL: { valor: EstadoPapel; nombre: string }[] = [
  { valor: 'si', nombre: 'Lo tenemos' },
  { valor: 'falta', nombre: 'Falta' },
  { valor: 'tramite', nombre: 'En trámite' },
  { valor: 'no_aplica', nombre: 'No aplica' },
];
export const esEstadoPapel = (x: unknown): x is EstadoPapel => ESTADOS_PAPEL.some((e) => e.valor === x);
/** Papeles que se le piden a un auto según sea nuevo o seminuevo. */
export const papelesDe = (condicion: string) => PAPELES.filter((p) => condicion !== 'nuevo' || p.nuevos);
/** Con cuántos días de anticipación se avisa que un papel vence. */
export const DIAS_AVISO_PAPEL = 30;

// ---------------------------------------------------------------------------
// Gastos

export const GASTOS: { clave: string; nombre: string }[] = [
  { clave: 'taller', nombre: 'Taller' },
  { clave: 'llantas', nombre: 'Llantas y refacciones' },
  { clave: 'limpieza', nombre: 'Lavado y detallado' },
  { clave: 'tramites', nombre: 'Trámites y papeles' },
  { clave: 'traslado', nombre: 'Traslado o grúa' },
  { clave: 'otro', nombre: 'Otro' },
];
export const nombreGasto = (k: string) => GASTOS.find((g) => g.clave === k)?.nombre ?? 'Otro';

// ---------------------------------------------------------------------------
// Entrega al cliente

export const ENTREGA: { clave: string; nombre: string; detalle: string }[] = [
  { clave: 'pago', nombre: 'Pago completo', detalle: 'De contado, o el crédito ya autorizado y depositado' },
  { clave: 'factura', nombre: 'Factura', detalle: 'A nombre del cliente' },
  { clave: 'placas', nombre: 'Placas o permiso', detalle: 'Para que pueda circular' },
  { clave: 'lavado', nombre: 'Lavado y gasolina', detalle: 'Limpio por dentro y por fuera, con tanque para salir' },
  { clave: 'llaves', nombre: 'Llaves y accesorios', detalle: 'Las dos llaves, herramienta, llanta de refacción y manuales' },
];

// ---------------------------------------------------------------------------
// Avalúo de autos a cuenta

export type ValorPunto = 'bien' | 'regular' | 'mal';
export const PUNTOS_AVALUO: { clave: string; nombre: string; detalle: string }[] = [
  { clave: 'motor', nombre: 'Motor', detalle: 'Arranque en frío, ruidos, fugas, humo' },
  { clave: 'transmision', nombre: 'Transmisión', detalle: 'Cambios suaves, sin tirones ni ruidos' },
  { clave: 'frenos', nombre: 'Frenos y suspensión', detalle: 'Balatas, discos, amortiguadores, dirección' },
  { clave: 'llantas', nombre: 'Llantas y rines', detalle: 'Vida de las cuatro y la de refacción' },
  { clave: 'carroceria', nombre: 'Carrocería y pintura', detalle: 'Golpes, repintes, óxido, cristales' },
  { clave: 'interior', nombre: 'Interior', detalle: 'Asientos, tablero, olores, tapicería' },
  { clave: 'electrico', nombre: 'Eléctrico y clima', detalle: 'Aire, luces, vidrios, testigos en el tablero' },
  { clave: 'papeles', nombre: 'Papeles', detalle: 'Factura, tenencias, sin adeudos ni reporte de robo' },
];
export const VALORES_PUNTO: { valor: ValorPunto; nombre: string }[] = [
  { valor: 'bien', nombre: 'Bien' },
  { valor: 'regular', nombre: 'Regular' },
  { valor: 'mal', nombre: 'Mal' },
];
export type PuntosAvaluo = Record<string, { v: ValorPunto; n?: string }>;

// ---------------------------------------------------------------------------
// Crédito

export interface AjustesCredito {
  /** Tasa anual en %, sin IVA */
  tasa: number;
  /** Comisión por apertura en % de lo financiado, sin IVA */
  comision: number;
  /** Enganche mínimo en % del precio */
  enganche: number;
  /** Plazos que se ofrecen, en meses */
  plazos: number[];
  /** Días que vale la cotización */
  vigencia: number;
}
export const CREDITO_INICIAL: AjustesCredito = { tasa: 14.9, comision: 2, enganche: 20, plazos: [12, 24, 36, 48, 60], vigencia: 7 };
const IVA = 0.16;

/** Mensualidad fija, con el IVA de los intereses incluido. `plazo` 0 = de contado. */
export function calcularCredito(o: { precio: number; enganche: number; plazo: number; tasa: number; comision: number }) {
  const enganche = o.plazo === 0 ? o.precio : Math.min(Math.max(0, o.enganche), o.precio);
  const financiado = o.precio - enganche;
  const apertura = Math.round(financiado * (o.comision / 100) * (1 + IVA));
  const i = (o.tasa / 100 / 12) * (1 + IVA);
  const mensualidad = !financiado || !o.plazo ? 0 : Math.round(i === 0 ? financiado / o.plazo : (financiado * i) / (1 - (1 + i) ** -o.plazo));
  return {
    enganche,
    financiado,
    apertura,
    mensualidad,
    /** Lo que se paga el primer día */
    inicial: enganche + apertura,
    /** Todo lo que se paga al final */
    total: enganche + apertura + mensualidad * o.plazo,
  };
}

// ---------------------------------------------------------------------------
// Guardias

export const GUARDIAS: { clave: string; nombre: string; detalle: string; inicia: string; termina: string }[] = [
  { clave: 'cierre', nombre: 'Cierre', detalle: 'Se queda hasta tarde y cierra la agencia', inicia: '18:00', termina: '21:00' },
  { clave: 'finde', nombre: 'Fin de semana', detalle: 'Atiende sábado, domingo o día festivo', inicia: '10:00', termina: '18:00' },
  { clave: 'apertura', nombre: 'Apertura', detalle: 'Llega antes y abre la agencia', inicia: '07:30', termina: '09:00' },
];
export const nombreGuardia = (k: string) => GUARDIAS.find((g) => g.clave === k)?.nombre ?? 'Guardia';
/** «18:00» → «6:00 p.m.» */
export function hora12(h: string): string {
  const [a, b] = h.split(':').map(Number);
  return `${a % 12 || 12}:${String(b).padStart(2, '0')} ${a < 12 ? 'a.m.' : 'p.m.'}`;
}
/** Horas que dura una guardia («18:00» a «21:00» = 3). */
export function horasGuardia(g: { starts: string; ends: string }): number {
  const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return Math.max(0, min(g.ends) - min(g.starts)) / 60;
}

// ---------------------------------------------------------------------------
// Tiempos

/** Minutos a partir de los cuales una prueba de manejo se considera larga. */
export const MINUTOS_PRUEBA = 60;

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / DIA);
