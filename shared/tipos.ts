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
  address: string | null;
  phone: string | null;
  active: number;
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
  from_agency_name: string | null;
  driver_id: string | null;
  driver_name: string | null;
  started_at: string;
  started_by_id: string | null;
  started_by_name: string | null;
  notes: string | null;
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
  cover_photo_id: string | null;
  created_at: string;
  updated_at: string;
  transito: Transito | null;
  reportes_abiertos: number;
}

export interface Evento {
  id: string;
  type: string;
  message: string;
  created_at: string;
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
  driver_name: string | null;
  started_by_name: string | null;
  started_at: string;
  closed_by_name: string | null;
  closed_at: string | null;
  notes: string | null;
  close_notes: string | null;
}

export interface Resumen {
  total: number;
  en_transito: number;
  por_estado: Record<EstadoCarro, number>;
  por_agencia: {
    id: string;
    name: string;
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
}
