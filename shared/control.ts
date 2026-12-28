// Reglas y listas del control de salidas, la preparación, la rotación, los resultados y los módulos. Las usan el servidor y la app.
// Sin imports de código para que los datos de ejemplo (scripts/seed.ts) también puedan usarlo desde Node.

const DIA = 86_400_000;

// ---------------------------------------------------------------------------
// Caseta: ¿este auto puede salir de aquí?

export type MotivoPaso = 'traslado' | 'prueba' | 'entregado' | 'sin_registro' | 'otro_lugar';

export interface DatosPaso {
  agency_id: string | null;
  agency_name: string | null;
  delivered_at: string | null;
  transito: { from_agency_name: string | null; to_agency_id: string; to_agency_name: string; driver_name: string | null } | null;
  prueba: { seller_name: string } | null;
}

/** Decide con lo que está registrado. `lugar` es la agencia donde está la caseta. */
export function decidirPaso(c: DatosPaso, lugar: string): { autorizado: boolean; motivo: MotivoPaso; texto: string } {
  // Mientras va en camino, agency_id sigue siendo la agencia de donde salió
  const aqui = c.agency_id === lugar;
  if (!aqui) {
    if (c.transito?.to_agency_id === lugar) {
      return { autorizado: false, motivo: 'otro_lugar', texto: `Viene llegando de ${c.transito.from_agency_name ?? 'otra agencia'}. Que alguien confirme su llegada; para volver a salir necesita otro registro.` };
    }
    return { autorizado: false, motivo: 'otro_lugar', texto: `La app dice que está en ${c.agency_name ?? 'otro lugar'}, no aquí. Avisa a un gerente antes de dejarlo salir.` };
  }
  if (c.delivered_at) return { autorizado: true, motivo: 'entregado', texto: 'Ya se vendió y se entregó a su dueño.' };
  if (c.prueba) return { autorizado: true, motivo: 'prueba', texto: `Sale a prueba de manejo con ${c.prueba.seller_name}.` };
  if (c.transito) return { autorizado: true, motivo: 'traslado', texto: `Va a ${c.transito.to_agency_name}. Lo lleva ${c.transito.driver_name ?? 'alguien'}.` };
  return { autorizado: false, motivo: 'sin_registro', texto: 'Nadie registró su salida. Quien lo lleva debe registrarla en la app antes de salir.' };
}

export const NOMBRE_MOTIVO: Record<MotivoPaso, string> = {
  traslado: 'Traslado registrado',
  prueba: 'Prueba de manejo',
  entregado: 'Entregado al cliente',
  sin_registro: 'Sin registro de salida',
  otro_lugar: 'La app lo tiene en otro lugar',
};

// ---------------------------------------------------------------------------
// Preparación para la venta

export const ETAPAS: { clave: string; nombre: string; detalle: string }[] = [
  { clave: 'recepcion', nombre: 'Recepción', detalle: 'Revisar cómo llegó y juntar sus papeles y llaves' },
  { clave: 'mecanica', nombre: 'Mecánica', detalle: 'Diagnóstico, servicio y refacciones' },
  { clave: 'estetica', nombre: 'Hojalatería y pintura', detalle: 'Golpes, rayones y cristales' },
  { clave: 'detallado', nombre: 'Detallado', detalle: 'Lavado, pulido e interiores' },
  { clave: 'fotos', nombre: 'Fotos y precio', detalle: 'Fotos, precio y ficha del QR' },
];
export const esEtapa = (x: unknown): x is string => typeof x === 'string' && ETAPAS.some((e) => e.clave === x);
export const nombreEtapa = (k: string) => ETAPAS.find((e) => e.clave === k)?.nombre ?? k;

export interface AjustesPreparacion {
  /** Días que se da a cada etapa */
  dias: Record<string, number>;
}
export const PREPARACION_INICIAL: AjustesPreparacion = { dias: { recepcion: 1, mecanica: 2, estetica: 2, detallado: 1, fotos: 1 } };
/** Días para dejarlo listo: la suma de las etapas. */
export const metaPreparacion = (a: AjustesPreparacion) => ETAPAS.reduce((s, e) => s + (a.dias[e.clave] ?? 0), 0);

// ---------------------------------------------------------------------------
// Rotación: lo que cuesta tener un auto parado

export interface AjustesRotacion {
  /** Lo que cobra al año el plan piso o el crédito con que se compró, en % del costo del auto */
  tasa: number;
  /** Gasto fijo por auto al día: seguro, vigilancia, renta del patio… */
  fijo: number;
  /** Días sin intereses de los nuevos, si la financiera los da */
  gracia: number;
}
/** Valores de ejemplo: cada agencia pone los suyos. */
export const ROTACION_INICIAL: AjustesRotacion = { tasa: 14, fijo: 50, gracia: 0 };

/** Lo que cuesta cada día (ya pasada la gracia) y lo que lleva acumulado un auto. */
export function costoParado(costo: number | null, dias: number, nuevo: boolean, a: AjustesRotacion) {
  const interes = ((costo ?? 0) * a.tasa) / 100 / 360;
  const conInteres = Math.max(0, dias - (nuevo ? a.gracia : 0));
  const gracia = nuevo && dias < a.gracia;
  return { dia: Math.round((gracia ? 0 : interes) + a.fijo), acumulado: Math.round(interes * conInteres + a.fijo * dias) };
}
export const diasDesdeAlta = (alta: string, ahora: number) => Math.max(0, Math.floor((ahora - Date.parse(alta)) / DIA));

export const RANGOS: { clave: string; nombre: string; desde: number; accion: string }[] = [
  { clave: 'r0', nombre: 'Hasta 30 días', desde: 0, accion: 'Que tenga fotos, precio y su etiqueta QR.' },
  { clave: 'r31', nombre: '31 a 45 días', desde: 31, accion: 'Revisar precio y fotos; ofrecerlo a clientes que ya preguntaron.' },
  { clave: 'r46', nombre: '46 a 60 días', desde: 46, accion: 'Comparar con el mercado y ajustar el precio.' },
  { clave: 'r61', nombre: '61 a 90 días', desde: 61, accion: 'Moverlo a la agencia donde más se vende o ponerlo en oferta.' },
  { clave: 'r91', nombre: 'Más de 90 días', desde: 91, accion: 'Decidir ya: oferta fuerte o venta a otro comerciante.' },
];
export const rangoDe = (dias: number) => [...RANGOS].reverse().find((r) => dias >= r.desde)!;

// ---------------------------------------------------------------------------
// Resultados: metas del piloto

export const METAS = {
  /** % del personal que registró algo en la última semana */
  personas: 80,
  /** % de salidas revisadas en caseta que ya tenían registro */
  registro: 90,
  /** % de autos que se encontraron en el conteo */
  conteo: 98,
  /** Minutos para encontrar un auto */
  minutos: 2,
} as const;

// ---------------------------------------------------------------------------
// Módulos: lo que se puede apagar para empezar con poco. Buscar, mover, llaves, conteos y personal no se apagan.

export const MODULOS: { clave: string; nombre: string; detalle: string; esencial?: boolean }[] = [
  { clave: 'caseta', nombre: 'Caseta', detalle: 'Revisar en la salida que cada auto tenga registro', esencial: true },
  { clave: 'danos', nombre: 'Golpes y daños', detalle: 'Qué tiene cada auto y quién lo traía antes de que apareciera', esencial: true },
  { clave: 'resultados', nombre: 'Resultados', detalle: 'Cuánto se usa la app y cuánto tiempo ahorra', esencial: true },
  { clave: 'preparacion', nombre: 'Preparación', detalle: 'Etapas de cada auto hasta que está listo para venderse' },
  { clave: 'taller', nombre: 'Taller', detalle: 'Órdenes con costo y fecha prometida' },
  { clave: 'papeles', nombre: 'Papeles', detalle: 'Qué le falta a cada auto y qué está por vencer' },
  { clave: 'prospectos', nombre: 'Seguimiento de clientes', detalle: 'Quién preguntó, qué busca y cuándo hay que llamarle' },
  { clave: 'solicitudes', nombre: 'Pedidos entre agencias', detalle: 'Pedirle un auto a otra agencia del grupo' },
  { clave: 'citas', nombre: 'Citas y pruebas de manejo', detalle: 'Agenda de los asesores' },
  { clave: 'cotizaciones', nombre: 'Cotizaciones', detalle: 'Mensualidades y hoja para el cliente' },
  { clave: 'avaluos', nombre: 'Avalúos', detalle: 'Autos que los clientes dejan a cuenta' },
  { clave: 'rotacion', nombre: 'Rotación y costo', detalle: 'Lo que cuesta cada auto parado y qué hacer con él' },
  { clave: 'ventas', nombre: 'Reporte de ventas', detalle: 'Ventas por mes, agencia y asesor' },
  { clave: 'guardias', nombre: 'Guardias', detalle: 'Quién abre, quién cierra y los fines de semana' },
];
export const esModulo = (x: unknown): x is string => typeof x === 'string' && MODULOS.some((m) => m.clave === x);
/** Lo que se apaga para empezar solo con ubicación, traslados, llaves, conteos y caseta. */
export const OCULTOS_PILOTO = MODULOS.filter((m) => !m.esencial).map((m) => m.clave);

/** Qué módulo usa cada ruta de la API (la primera parte) */
export const MODULO_DE_RUTA: Record<string, string> = {
  caseta: 'caseta', resultados: 'resultados', preparacion: 'preparacion', taller: 'taller', papeles: 'papeles', citas: 'citas',
  cotizaciones: 'cotizaciones', avaluos: 'avaluos', rotacion: 'rotacion', ventas: 'ventas', guardias: 'guardias',
  prospectos: 'prospectos', danos: 'danos', solicitudes: 'solicitudes',
};
/** Qué módulo está detrás de cada recordatorio. Una prueba de manejo en curso se avisa siempre. */
export const MODULO_DE_AVISO: Record<string, string> = { cita: 'citas', taller: 'taller', papeles: 'papeles', guardia: 'guardias', avaluo: 'avaluos', caseta: 'caseta', preparacion: 'preparacion', seguimiento: 'prospectos', busca: 'prospectos', dano: 'danos', solicitud: 'solicitudes' };

/** Horas que alguien puede traer unas llaves antes de que la app le pida regresarlas */
export const HORAS_LLAVES = 8;
