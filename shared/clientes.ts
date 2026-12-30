// Listas y reglas del seguimiento de clientes, los daños y el aviso de privacidad. Sin imports, para usarlas también desde Node.

export type EtapaCliente = 'nuevo' | 'contactado' | 'cita' | 'negociando' | 'ganado' | 'perdido';
export const ETAPAS_CLIENTE: { clave: EtapaCliente; nombre: string }[] = [
  { clave: 'nuevo', nombre: 'Nuevo' },
  { clave: 'contactado', nombre: 'Contactado' },
  { clave: 'cita', nombre: 'Con cita' },
  { clave: 'negociando', nombre: 'Negociando' },
  { clave: 'ganado', nombre: 'Compró' },
  { clave: 'perdido', nombre: 'No compró' },
];
export const esEtapaCliente = (x: unknown): x is EtapaCliente => typeof x === 'string' && ETAPAS_CLIENTE.some((e) => e.clave === x);
export const nombreEtapaCliente = (x: string) => ETAPAS_CLIENTE.find((e) => e.clave === x)?.nombre ?? x;
export const cerrada = (e: EtapaCliente) => e === 'ganado' || e === 'perdido';

export const ORIGENES: { clave: string; nombre: string }[] = [
  { clave: 'piso', nombre: 'Vino a la agencia' },
  { clave: 'telefono', nombre: 'Llamó' },
  { clave: 'whatsapp', nombre: 'WhatsApp' },
  { clave: 'redes', nombre: 'Redes sociales' },
  { clave: 'portal', nombre: 'Portal de autos' },
  { clave: 'recomendado', nombre: 'Recomendado' },
  { clave: 'cliente', nombre: 'Ya era cliente' },
  { clave: 'qr', nombre: 'Escaneó un auto' },
];
export const nombreOrigen = (x: string) => ORIGENES.find((o) => o.clave === x)?.nombre ?? x;
export const RAZONES_PERDIDO = ['Precio', 'No le dieron crédito', 'Compró en otro lado', 'No teníamos el auto', 'Ya no contestó', 'Lo dejó para después'];

/** Últimos 10 dígitos de un teléfono de México; null si no está completo. */
export function telefono10(v: string | null | undefined): string | null {
  const d = (v ?? '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : null;
}

export const ZONAS: { clave: string; nombre: string }[] = [
  { clave: 'frente', nombre: 'Frente' },
  { clave: 'atras', nombre: 'Atrás' },
  { clave: 'izquierdo', nombre: 'Lado del chofer' },
  { clave: 'derecho', nombre: 'Lado del copiloto' },
  { clave: 'techo', nombre: 'Techo o cofre' },
  { clave: 'rines', nombre: 'Rines o llantas' },
  { clave: 'interior', nombre: 'Interior' },
  { clave: 'mecanica', nombre: 'Motor o tablero' },
];
export const DANOS: { clave: string; nombre: string }[] = [
  { clave: 'rayon', nombre: 'Rayón' },
  { clave: 'golpe', nombre: 'Golpe' },
  { clave: 'cristal', nombre: 'Cristal o faro' },
  { clave: 'faltante', nombre: 'Falta algo' },
  { clave: 'falla', nombre: 'Falla' },
  { clave: 'otro', nombre: 'Otro' },
];
export const GRAVEDAD = [
  { clave: 'leve', nombre: 'Leve' },
  { clave: 'media', nombre: 'Se nota' },
  { clave: 'grave', nombre: 'Grave' },
] as const;
export type Gravedad = (typeof GRAVEDAD)[number]['clave'];
export const nombreZona = (x: string) => ZONAS.find((z) => z.clave === x)?.nombre ?? x;
export const nombreDano = (x: string) => DANOS.find((z) => z.clave === x)?.nombre ?? x;
export const MAX_FOTOS_DANO = 4;

/** Gasolina en cuartos de tanque */
export const TANQUE = ['Vacío', '1/4', '1/2', '3/4', 'Lleno'];

export interface AjustesPrivacidad {
  responsable: string;
  domicilio: string;
  contacto: string;
}
export const PRIVACIDAD_INICIAL: AjustesPrivacidad = { responsable: '', domicilio: '', contacto: '' };
export const privacidadLista = (p: AjustesPrivacidad) => !!(p.responsable && p.domicilio && p.contacto);

export interface Prospecto {
  id: string;
  agency_id: string;
  agency_name: string;
  seller_id: string;
  seller_name: string;
  client_name: string;
  client_phone: string | null;
  source: string;
  stage: EtapaCliente;
  car_id: string | null;
  car_label: string | null;
  car_condition: 'nuevo' | 'seminuevo' | null;
  want: string | null;
  want_kind: 'nuevo' | 'seminuevo' | null;
  year_min: number | null;
  budget: number | null;
  next_on: string | null;
  lost_reason: string | null;
  privacy_at: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  /** Autos disponibles que cumplen con lo que busca */
  coincidencias: number;
}
export interface Dano {
  id: string;
  car_id: string;
  car_label: string;
  car_color: string | null;
  plates: string | null;
  agency_name: string | null;
  zone: string;
  kind: string;
  severity: Gravedad;
  notes: string | null;
  context: string | null;
  found_by_name: string | null;
  found_at: string;
  fixed_by_name: string | null;
  fixed_at: string | null;
  fix_notes: string | null;
  fotos: string[];
}
export interface Solicitud {
  id: string;
  car_id: string;
  car_label: string;
  car_color: string | null;
  car_status: string;
  from_agency_id: string;
  from_agency_name: string;
  to_agency_id: string;
  to_agency_name: string;
  needed_on: string | null;
  notes: string | null;
  status: 'pendiente' | 'aceptada' | 'rechazada' | 'cancelada' | 'enviada';
  answer: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  answered_by_name: string | null;
  answered_at: string | null;
  puede_responder: boolean;
  puede_cancelar: boolean;
}
