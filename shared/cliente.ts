// Datos de cada agencia o grupo que compra el software (clientes/<id>.json). Se fijan al compilar su copia.
import type { Emblema } from './emblema.ts';

/** La marca del cliente: sale en la app del personal, en las etiquetas y en la página que abre el QR. */
export interface Marca {
  /** «Grupo Trébol», «Autos Pérez» */
  nombre: string;
  /** En frases cortas: «Abriendo Trébol…» */
  corto: string;
  /** Subtítulo junto al logo */
  lema: string;
  /** Color principal y de acento, en #rrggbb */
  color: string;
  acento: string;
  /** Dibujo de un solo color: ícono de la app, pines del mapa y, si no hay logo, el encabezado */
  emblema: Emblema;
  /** Logo a color: vite.config.ts lo toma de clientes/<id>.png (o .jpg, .webp, .svg) si existe */
  logo: string | null;
}

/** Lugar de los datos de ejemplo (ver LUGARES en shared/demo.ts): lo que un cliente no cambia queda como está. */
export interface LugarDemo {
  name?: string;
  brand?: string | null;
  address?: string;
  notes?: string | null;
  lat?: number;
  lng?: number;
}

/** Auto nuevo con el que se cambia uno de los de ejemplo (ver CARROS en shared/demo.ts). */
export interface AutoDemo {
  brand: string;
  model: string;
  version: string;
  price: number;
  transmission: string;
  /** Lo que lee quien escanea el QR, si el auto de ejemplo trae descripción */
  texto?: string;
}

/** Agencia que se suma a las de los datos de ejemplo, con su asesor y sus autos nuevos. */
export interface AgenciaDemo {
  /** Solo minúsculas y números; también es su id en los datos de ejemplo */
  clave: string;
  name: string;
  brand: string;
  address: string;
  notes: string | null;
  lat: number;
  lng: number;
  /** Nombre inventado de quien vende ahí */
  asesor: string;
  autos: { model: string; version: string; color: string; price: number; transmission: string }[];
}

export interface Cliente extends Marca {
  /** Nombre del archivo: también separa los datos guardados en el navegador entre un cliente y otro */
  id: string;
  /** Aviso fijo en la demostración (por ejemplo, que no es un sitio oficial) */
  aviso?: string;
  /** Marca que se propone al dar de alta un auto, si la agencia vende una sola */
  marcaInicial?: string;
  /** Módulos apagados al estrenar la copia (claves de MODULOS en shared/control.ts). Dirección los prende o apaga después en la app. */
  ocultos?: string[];
  mapa: {
    /** Mapa dibujado que usa la demo (sin internet): src/mapa/base-<zona>.json */
    base: 'cdmx' | 'gdl';
    centro: [number, number];
    /** Zona donde están las agencias, para los textos de ayuda */
    zona: string;
  };
  /** Nombres y ubicación de los lugares en los datos de ejemplo */
  lugares?: Record<string, LugarDemo>;
  /** Qué auto nuevo toma el lugar de cada uno de los de ejemplo, por modelo: { "Sienna": { … } } */
  autos?: Record<string, AutoDemo>;
  /** Agencias además de las seis de los datos de ejemplo */
  agencias?: AgenciaDemo[];
}

/** Lo que un cliente cambia de los datos de ejemplo. */
export type DatosDemo = Pick<Cliente, 'lugares' | 'autos' | 'agencias'>;
