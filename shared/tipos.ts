import type { TipoUbicacion } from './mapas';
import type { Permiso } from './permisos';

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
  /** Catálogo para clientes */
  published: number;
  sale_price: number | null;
  promo_text: string | null;
  promo_until: string | null;
  public_description: string | null;
  /** De qué agencia es el carro (su inventario), aunque esté en otro lugar. */
  home_agency_id: string | null;
  home_agency_name: string | null;
  cover_photo_id: string | null;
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

/** Lo que ve un cliente en el catálogo: sin placas, VIN, notas ni historial. */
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
  cover_photo_id: string | null;
  public_description?: string | null;
  fotos?: string[];
  en_camino: boolean;
  agencia: { id: string; name: string; address: string | null; phone: string | null; lat: number | null; lng: number | null } | null;
}

export interface Promocion {
  id: string;
  title: string;
  body: string | null;
  condition: Condicion | null;
  until: string | null;
  active: number;
  created_at: string;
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
  icono: 'llegada' | 'llevas' | 'demora' | 'aviso' | 'cuentas' | 'foto' | 'precio' | 'antiguo' | 'conteo' | 'apartado';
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
