// Identidad del grupo de agencias. El mismo código sirve para varios grupos: se elige al compilar con VITE_GRUPO.
//   (sin valor) → Grupo Trébol (la app de siempre)
//   dalton      → demostración para Grupo Dalton (propuesta; no es un sitio oficial del grupo)

export type IdGrupo = 'trebol' | 'dalton';

export interface Grupo {
  id: IdGrupo;
  /** Nombre del grupo, para la app del equipo: «Grupo Trébol» */
  nombre: string;
  /** Nombre corto, en frases como «Abriendo Trébol…» */
  corto: string;
  /** Nombre del sitio para clientes (catálogo) */
  clientes: string;
  /** Subtítulo del logo en la app del equipo */
  lema: string;
  /** Subtítulo del logo en el sitio para clientes */
  lemaClientes: string;
  /** Prefijo de las claves que se guardan en el navegador, para que dos grupos no se mezclen */
  clave: string;
  /** Color de la barra del navegador (azul oscuro de la marca) */
  colorTema: string;
  /** Centro del mapa cuando todavía no hay agencias */
  centroMapa: [number, number];
  /** Zona donde están las agencias (textos de ayuda) */
  zona: string;
  /** Aviso fijo de la demostración: no es un sitio oficial */
  avisoDemo: string | null;
  /** Ejemplos en el buscador del catálogo */
  ejemploBusqueda: string;
  /** Marca que se propone al dar de alta un carro (si la agencia de la persona no vende una sola marca) */
  marcaInicial: string;
}

const TREBOL: Grupo = {
  id: 'trebol',
  nombre: 'Grupo Trébol',
  corto: 'Trébol',
  clientes: 'Trébol Agencias',
  lema: 'Inventario de nuevos y seminuevos',
  lemaClientes: 'Grupo Trébol',
  clave: 'trebol',
  colorTema: '#12408a',
  centroMapa: [19.4, -99.03],
  zona: 'Ciudad de México y Estado de México',
  avisoDemo: null,
  ejemploBusqueda: 'Onix, Tracker, pickup…',
  marcaInicial: 'Chevrolet',
};

const DALTON: Grupo = {
  id: 'dalton',
  nombre: 'Grupo Dalton',
  corto: 'Dalton',
  clientes: 'Grupo Dalton',
  lema: 'Inventario de nuevos y seminuevos',
  lemaClientes: 'Autos nuevos y seminuevos',
  clave: 'dalton',
  colorTema: '#1a355b',
  centroMapa: [20.665, -103.39],
  zona: 'zona metropolitana de Guadalajara',
  avisoDemo: 'Propuesta de demostración con datos de ejemplo. No es un sitio oficial de Grupo Dalton.',
  ejemploBusqueda: 'Corolla, CR-V, Sportage…',
  marcaInicial: '',
};

/** El grupo con el que se compiló esta versión. */
export const GRUPO: Grupo = import.meta.env.VITE_GRUPO === 'dalton' ? DALTON : TREBOL;

export const ES_DALTON = GRUPO.id === 'dalton';
