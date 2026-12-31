import type { TipoUbicacion } from './mapas';
import type { Permiso } from './permisos';
import type { EstadoPapel, PuntosAvaluo } from './operacion';

export type EstadoCarro = 'disponible' | 'apartado' | 'vendido' | 'taller';
export type EstadoUsuario = 'pendiente' | 'activo' | 'desactivado' | 'rechazado';

export const ESTADOS_CARRO: { valor: EstadoCarro; nombre: string }[] = [
  { valor: 'disponible', nombre: 'Disponible' },
  { valor: 'apartado', nombre: 'Apartado' },
  { valor: 'vendido', nombre: 'Vendido' },
  { valor: 'taller', nombre: 'En taller' },
];

export type Condicion = 'nuevo' | 'seminuevo';

export const CONDICIONES: { valor: Condicion; nombre: string }[] = [
  { valor: 'nuevo', nombre: 'Nuevo' },
  { valor: 'seminuevo', nombre: 'Seminuevo' },
];

export const TRANSMISIONES = ['Automática', 'Manual', 'CVT'];

export interface Agencia {
  id: string;
  name: string;
  kind: TipoUbicacion;
  /** Marca que vende (Toyota, Honda…); null = sin marca fija */
  brand: string | null;
  address: string | null;
  phone: string | null;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  maps_url: string | null;
  active: number;
  /** Carros que están ahí ahora (sin vendidos ni en camino) */
  carros?: number;
  disponibles?: number;
  en_taller?: number;
  llegando?: number;
  nuevos?: number;
  seminuevos?: number;
}

export interface Usuario {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: EstadoUsuario;
  permissions: Permiso[];
  agency_id: string | null;
  agency_name?: string | null;
  created_at: string;
  last_login_at?: string | null;
}

export interface Transito {
  id: string;
  to_agency_id: string;
  to_agency_name: string;
  to_agency_kind: TipoUbicacion;
  to_agency_lat: number | null;
  to_agency_lng: number | null;
  from_agency_name: string | null;
  driver_id: string | null;
  driver_name: string | null;
  started_at: string;
  started_by_id: string | null;
  started_by_name: string | null;
  notes: string | null;
  /** Traspaso: al llegar, el carro pasa a ser de la agencia destino. */
  transfer: boolean;
}

export interface Carro {
  id: string;
  stock_number: string | null;
  vin: string | null;
  plates: string | null;
  brand: string;
  model: string;
  version: string | null;
  year: number | null;
  color: string | null;
  mileage: number | null;
  transmission: string | null;
  price: number | null;
  status: EstadoCarro;
  condition: Condicion;
  notes: string | null;
  agency_id: string | null;
  agency_name: string | null;
  agency_kind: TipoUbicacion | null;
  agency_lat: number | null;
  agency_lng: number | null;
  /** Ficha del QR: 1 = se muestra a quien escanea el auto */
  published: number;
  sale_price: number | null;
  promo_text: string | null;
  promo_until: string | null;
  public_description: string | null;
  /** De qué agencia es el carro (su inventario), aunque esté en otro lugar. */
  home_agency_id: string | null;
  home_agency_name: string | null;
  cover_photo_id: string | null;
  /** Foto de las placas (solo la ve el personal) */
  plates_photo_id: string | null;
  created_at: string;
  updated_at: string;
  transito: Transito | null;
  reportes_abiertos: number;
  /** Última vez que alguien lo vio físicamente (conteo de patio o llegada confirmada) */
  seen_at: string | null;
  seen_by_name: string | null;
  seen_agency_name: string | null;
  /** Apartado: quién lo apartó, para qué cliente y hasta cuándo (AAAA-MM-DD) */
  reserved_by: string | null;
  reserved_by_name: string | null;
  reserved_for: string | null;
  reserved_until: string | null;
  /** Venta: quién la cerró y cuándo */
  sold_by: string | null;
  sold_by_name: string | null;
  sold_at: string | null;
  /** En cuánto se vendió */
  sold_price: number | null;
  /** Cuándo se entregó al cliente: desde ahí ya no está en ningún patio */
  delivered_at: string | null;
  /** Cajón o fila donde está estacionado */
  spot: string | null;
  /** Llaves: quién las trae, o dónde están guardadas */
  key_holder_id: string | null;
  key_holder_name: string | null;
  key_place: string | null;
  key_at: string | null;
  /** Prueba de manejo en curso */
  prueba: { id: string; seller_id: string; seller_name: string; out_at: string } | null;
}

export interface Evento {
  id: string;
  type: string;
  message: string;
  created_at: string;
  user_id?: string | null;
  user_name: string | null;
}

export interface Foto {
  id: string;
  created_at: string;
}

export interface Reporte {
  id: string;
  agency_id: string | null;
  agency_name: string | null;
  notes: string | null;
  status: 'abierto' | 'confirmado' | 'descartado';
  created_by: string | null;
  created_by_name: string | null;
  created_at: string;
  resolved_by_name: string | null;
  resolved_at: string | null;
  resolution: string | null;
}

export interface CarroDetalle extends Carro {
  fotos: Foto[];
  historial: Evento[];
  reportes: Reporte[];
  created_by_name: string | null;
  created_by_id: string | null;
  /** Sus fotos no se borran aunque cumplan el plazo */
  no_borrar: boolean;
}

export type EstadoTraslado = 'transito' | 'entregado' | 'cancelado';

/** Una fila de la bitácora de movimientos. */
export interface Movimiento {
  id: string;
  car_id: string;
  car_label: string;
  car_plates: string | null;
  car_stock: string | null;
  car_color: string | null;
  status: EstadoTraslado;
  from_agency_name: string | null;
  to_agency_name: string;
  from_agency_id?: string | null;
  from_agency_kind?: string | null;
  to_agency_id?: string;
  to_agency_kind?: string | null;
  driver_id?: string | null;
  started_by_id?: string | null;
  closed_by_id?: string | null;
  driver_name: string | null;
  started_by_name: string | null;
  started_at: string;
  closed_by_name: string | null;
  closed_at: string | null;
  notes: string | null;
  close_notes: string | null;
  transfer: number;
}

export interface Resumen {
  total: number;
  en_transito: number;
  por_estado: Record<EstadoCarro, number>;
  por_agencia: {
    id: string;
    name: string;
    kind: TipoUbicacion;
    lat: number | null;
    lng: number | null;
    total: number;
    disponible: number;
    apartado: number;
    vendido: number;
    taller: number;
    llegando: number;
  }[];
  transitos: (Transito & { car_id: string; car_label: string })[];
  actividad: (Evento & { car_id: string; car_label: string })[];
  reportes: (Reporte & { car_id: string; car_label: string; car_agency_name: string | null; car_en_transito: boolean })[];
  usuarios_pendientes: number;
  /** Carros en inventario por días desde su alta */
  antiguedad: { hasta30: number; de31a60: number; de61a90: number; mas90: number };
}

/** Lo que ve quien escanea el QR de un auto: sin placas, VIN, notas ni historial. */
export interface CarroPublico {
  id: string;
  condition: Condicion;
  brand: string;
  model: string;
  version: string | null;
  year: number | null;
  color: string | null;
  mileage: number | null;
  transmission: string | null;
  price: number | null;
  /** Precio de oferta vigente (si hay) */
  sale_price: number | null;
  promo_text: string | null;
  promo_until: string | null;
  stock_number: string | null;
  public_description: string | null;
  fotos: string[];
  /** Agencia donde está (null si va en camino) */
  agencia: string | null;
  /** Qué puede pedir quien escanea: que le llamen, o una cita */
  pide: { info: boolean; cita: boolean };
}

/** Una línea del registro de actividad: algo que le pasó a un carro, un cambio a una persona o un conteo de patio. */
export interface EntradaRegistro {
  fuente: 'carro' | 'personal' | 'conteo' | 'lugar';
  id: string;
  tipo: string;
  message: string;
  created_at: string;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  car_id: string | null;
  car_label: string | null;
  condition: Condicion | null;
  quitado: number;
  agency_name: string | null;
  persona_id: string | null;
  persona_name: string | null;
  agency_id: string | null;
  cover_photo_id: string | null;
  color: string | null;
}

/** Algo que le toca hacer a la persona hoy. */
export interface Pendiente {
  clave: string;
  /** urgente (rojo), atencion (ámbar), info (azul) */
  nivel: 'urgente' | 'atencion' | 'info';
  icono: 'llegada' | 'llevas' | 'demora' | 'aviso' | 'cuentas' | 'foto' | 'precio' | 'placas' | 'antiguo' | 'conteo' | 'apartado' | 'cita' | 'prueba' | 'taller' | 'avaluo' | 'entrega' | 'llaves' | 'papeles' | 'guardia' | 'cliente' | 'solicitud';
  titulo: string;
  detalle: string;
  enlace: string;
  n: number;
}

export interface Conteo {
  id: string;
  agency_id: string;
  agency_name: string;
  user_id: string;
  user_name: string | null;
  started_at: string;
  created_at: string;
  expected: number;
  found: number;
  missing: number;
  extra: number;
  notes: string | null;
}

// ---------------------------------------------------------------------------
// Operación diaria (worker/rutas/operacion.ts, citas.ts, taller.ts, avaluos.ts, cotizaciones.ts, ventas.ts, avisos.ts)

export interface Papel {
  kind: string;
  status: EstadoPapel;
  expires_on: string | null;
  note: string | null;
  updated_by_name: string | null;
  updated_at: string;
}

export interface Gasto {
  id: string;
  kind: string;
  description: string | null;
  amount: number;
  spent_on: string;
  created_by_name: string | null;
}

export interface OrdenTaller {
  id: string;
  car_id: string;
  car_label: string;
  car_color: string | null;
  car_plates: string | null;
  car_stock: string | null;
  car_cover: string | null;
  car_condition: Condicion;
  shop: string;
  agency_id: string | null;
  work: string;
  /** null también cuando quien consulta no puede ver costos */
  estimate: number | null;
  final_cost: number | null;
  promised_on: string | null;
  status: 'abierta' | 'terminada' | 'cancelada';
  created_by_name: string | null;
  created_at: string;
  closed_by_name: string | null;
  closed_at: string | null;
  close_notes: string | null;
  /** Cosas por hacer; las hechas traen quién y cuándo */
  tasks: TareaTaller[];
  /** Dónde está el auto ahora y a dónde regresa cuando quede */
  car_agency_id: string | null;
  car_place: string | null;
  car_home: string | null;
  car_to_agency_id: string | null;
}
export interface TareaTaller {
  n: string;
  by?: string;
  at?: string;
}

export interface Entrega {
  scheduled_on: string | null;
  /** Lo que ya está listo: quién lo marcó y cuándo */
  items: Record<string, { by: string; at: string }>;
  signature: string | null;
  signed_name: string | null;
  signed_at: string | null;
  delivered_at: string | null;
  delivered_by_name: string | null;
}

export type EstadoCita = 'agendada' | 'en_prueba' | 'hecha' | 'no_vino' | 'cancelada';
export interface Cita {
  id: string;
  kind: 'visita' | 'prueba';
  car_id: string | null;
  car_label: string | null;
  car_color: string | null;
  car_cover: string | null;
  agency_id: string;
  agency_name: string;
  client_name: string;
  client_phone: string | null;
  seller_id: string;
  seller_name: string;
  starts_at: string;
  notes: string | null;
  status: EstadoCita;
  out_at: string | null;
  back_at: string | null;
  result: string | null;
  /** La pidió el cliente al escanear el auto y falta confirmarla con él */
  to_confirm: number;
}

export interface Cotizacion {
  id: string;
  agency_id: string | null;
  car_id: string;
  car_label: string;
  car_version: string | null;
  car_color: string | null;
  car_condition: Condicion;
  car_stock: string | null;
  car_mileage: number | null;
  car_cover: string | null;
  agency_name: string | null;
  agency_phone: string | null;
  client_name: string;
  client_phone: string | null;
  price: number;
  down: number;
  months: number;
  rate: number;
  fee_pct: number;
  monthly: number;
  valid_until: string;
  created_by: string;
  seller_name: string | null;
  seller_phone: string | null;
  created_at: string;
}

export type EstadoAvaluo = 'revision' | 'ofrecido' | 'aceptado' | 'rechazado';
export interface Avaluo {
  id: string;
  agency_id: string;
  agency_name: string;
  client_name: string;
  client_phone: string | null;
  brand: string;
  model: string;
  version: string | null;
  year: number | null;
  color: string | null;
  mileage: number | null;
  transmission: string | null;
  plates: string | null;
  vin: string | null;
  points: PuntosAvaluo;
  notes: string | null;
  repairs: number | null;
  offer: number | null;
  status: EstadoAvaluo;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  offered_by_name: string | null;
  offered_at: string | null;
  closed_by_name: string | null;
  closed_at: string | null;
  close_notes: string | null;
  car_id: string | null;
  portada: string | null;
}
export interface AvaluoDetalle extends Avaluo {
  fotos: Foto[];
}

/** Todo lo que se lleva de un auto además de su ficha. */
export interface Expediente {
  /** Etapa de preparación en la que va, y desde cuándo está listo si ya la terminó */
  etapa: { stage: string; entered_at: string } | null;
  listo_desde: string | null;
  papeles: Papel[];
  ordenes: OrdenTaller[];
  entrega: Entrega | null;
  /** Citas y pruebas por venir o en curso, y las últimas que hubo (solo para quien vende o es gerente) */
  citas: Cita[];
  cotizaciones: Pick<Cotizacion, 'id' | 'client_name' | 'price' | 'down' | 'months' | 'monthly' | 'valid_until' | 'seller_name' | 'created_at'>[];
  /** null si la persona no puede ver costos de este auto */
  costos: { cost: number | null; gastos: Gasto[] } | null;
}

export interface Venta {
  id: string;
  label: string;
  version: string | null;
  color: string | null;
  condition: Condicion;
  stock_number: string | null;
  agency_id: string | null;
  agency_name: string | null;
  seller_id: string | null;
  seller_name: string | null;
  /** Línea de quien vendió: si no es la del auto, vendió fuera de su línea */
  seller_area: string | null;
  client: string | null;
  sold_at: string;
  sold_price: number | null;
  /** Días que tardó en venderse desde su alta */
  dias: number;
  /** Costo de compra y gastos (null sin permiso o sin dato) */
  cost: number | null;
  gastos: number | null;
}

export interface Aviso {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string;
  created_at: string;
  read_at: string | null;
}

export interface Guardia {
  id: string;
  agency_id: string;
  agency_name: string;
  user_id: string;
  user_name: string;
  user_role: string;
  user_phone: string | null;
  day: string;
  kind: string;
  starts: string;
  ends: string;
  note: string | null;
  /** A quién le pidió que la cubra (falta que acepte) */
  swap_to: string | null;
  swap_to_name: string | null;
}

/** Un papel que falta o está por vencer, con su auto. */
export interface PapelPorArreglar {
  id: string;
  car_label: string;
  version: string | null;
  color: string | null;
  condition: Condicion;
  stock_number: string | null;
  cover_photo_id: string | null;
  agency_name: string | null;
  kind: string;
  status: EstadoPapel;
  expires_on: string | null;
  note: string | null;
}
