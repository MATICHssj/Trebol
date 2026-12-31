// Puestos del grupo. Cada uno trae permisos base; quien administra puede ajustarlos a la medida.
// Jerarquía: Dirección > Gerente general > Gerente de agencia > Gerente de nuevos / de seminuevos > valuador, asesor, patio.
// Cada quien administra solo a quien tiene un puesto más bajo que el suyo (Dirección, a todos).
import { TODOS_LOS_PERMISOS, type Permiso } from './permisos';

export type Rol = 'director' | 'gerente_general' | 'gerente' | 'gerente_nuevos' | 'gerente_seminuevos' | 'valuador' | 'vendedor' | 'patio' | 'preparador' | 'taller' | 'caseta';

/** Línea de carros: nuevos o seminuevos. null = las dos. */
export type Linea = 'nuevo' | 'seminuevo';

const GERENCIA: Permiso[] = ['carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.vender', 'carros.mover', 'caseta.revisar', 'autos.preparar', 'taller.trabajar', 'reportes.resolver', 'catalogo.gestionar', 'costos.ver', 'ventas.reporte', 'exportar', 'usuarios.agencia'];

export interface DatosRol {
  clave: Rol;
  nombre: string;
  /** Nombre en plural para los filtros */
  plural: string;
  /** Nombre corto para tablas */
  corto: string;
  detalle: string;
  nivel: number;
  permisos: Permiso[];
  /** Línea fija del puesto (null = las dos). Si no viene, la elige quien lo administra. */
  linea?: Linea | null;
}

export const ROLES: DatosRol[] = [
  {
    clave: 'director',
    corto: 'Dirección',
    nombre: 'Dirección',
    plural: 'Dirección',
    detalle: 'Ve y administra todo el grupo, incluidos los gerentes generales.',
    nivel: 5,
    permisos: TODOS_LOS_PERMISOS,
    linea: null,
  },
  {
    clave: 'gerente_general',
    corto: 'G. general',
    nombre: 'Gerente general',
    plural: 'Gerentes generales',
    detalle: 'De todas las agencias: administra el inventario y al personal de todo el grupo, incluidos los gerentes de cada agencia.',
    nivel: 4,
    permisos: TODOS_LOS_PERMISOS,
    linea: null,
  },
  {
    clave: 'gerente',
    corto: 'G. de agencia',
    nombre: 'Gerente de agencia',
    plural: 'Gerentes de agencia',
    detalle: 'Administra nuevos y seminuevos de sus agencias y a su personal, incluidos los gerentes de nuevos y de seminuevos.',
    nivel: 3,
    permisos: GERENCIA,
    linea: null,
  },
  {
    clave: 'gerente_nuevos',
    corto: 'G. de nuevos',
    nombre: 'Gerente de nuevos',
    plural: 'Gerentes de nuevos',
    detalle: 'Administra los carros nuevos de sus agencias y al personal de nuevos.',
    nivel: 2,
    permisos: GERENCIA,
    linea: 'nuevo',
  },
  {
    clave: 'gerente_seminuevos',
    corto: 'G. de seminuevos',
    nombre: 'Gerente de seminuevos',
    plural: 'Gerentes de seminuevos',
    detalle: 'Administra los seminuevos de sus agencias y al personal de seminuevos.',
    nivel: 2,
    permisos: GERENCIA,
    linea: 'seminuevo',
  },
  {
    clave: 'valuador',
    corto: 'Valuador',
    nombre: 'Valuador',
    plural: 'Valuadores',
    detalle: 'Da de alta los carros y actualiza sus datos.',
    nivel: 1,
    permisos: ['carros.agregar', 'carros.editar', 'carros.mover'],
  },
  {
    clave: 'vendedor',
    corto: 'Asesor',
    nombre: 'Asesor de ventas',
    plural: 'Asesores',
    detalle: 'Busca carros, los aparta y vende (nuevos y seminuevos), agrega los que llegan a su agencia, los mueve y confirma llegadas.',
    nivel: 1,
    permisos: ['carros.vender', 'carros.mover'],
  },
  {
    clave: 'patio',
    corto: 'Patio',
    nombre: 'Patio y traslados',
    plural: 'Patio',
    detalle: 'Mueve carros entre agencias y talleres y confirma llegadas.',
    nivel: 1,
    permisos: ['carros.mover', 'caseta.revisar'],
  },
  {
    clave: 'preparador',
    corto: 'Lavado',
    nombre: 'Lavado y preparación',
    plural: 'Lavado y preparación',
    detalle: 'Trabaja en la agencia: lava, repara y deja listos los autos. Marca lo que ya quedó.',
    nivel: 1,
    permisos: ['autos.preparar'],
  },
  {
    clave: 'taller',
    corto: 'Taller',
    nombre: 'Taller',
    plural: 'Taller',
    detalle: 'Trabaja en un taller: ve los autos que le mandan, lo que hay que hacerle a cada uno y a dónde regresan.',
    nivel: 1,
    permisos: ['taller.trabajar'],
    linea: null,
  },
  {
    clave: 'caseta',
    corto: 'Caseta',
    nombre: 'Caseta y vigilancia',
    plural: 'Caseta',
    detalle: 'Revisa en la salida que cada auto tenga registro. No mueve ni cambia nada más.',
    nivel: 1,
    permisos: ['caseta.revisar'],
    linea: null,
  },
];

const PORDEFECTO = ROLES.find((r) => r.clave === 'vendedor')!;

export const esRol = (x: unknown): x is Rol => typeof x === 'string' && ROLES.some((r) => r.clave === x);
export const rol = (x: string | null | undefined) => ROLES.find((r) => r.clave === x) ?? PORDEFECTO;
export const nombreRol = (x: string | null | undefined) => rol(x).nombre;
export const nivelRol = (x: string | null | undefined) => rol(x).nivel;
export const NIVEL_MAXIMO = Math.max(...ROLES.map((r) => r.nivel));

export const LINEAS: { valor: Linea; nombre: string }[] = [
  { valor: 'nuevo', nombre: 'Nuevos' },
  { valor: 'seminuevo', nombre: 'Seminuevos' },
];
export const esLinea = (x: unknown): x is Linea => x === 'nuevo' || x === 'seminuevo';
export const nombreLinea = (x: string | null | undefined) => (x === 'nuevo' ? 'Nuevos' : x === 'seminuevo' ? 'Seminuevos' : 'Nuevos y seminuevos');

/** La línea con la que queda una persona: la del puesto si es fija, si no la que se eligió. */
export function lineaFinal(r: Rol, pedida: Linea | null | undefined): Linea | null {
  const fija = rol(r).linea;
  return fija !== undefined ? fija : (pedida ?? null);
}

// ---------------------------------------------------------------------------
// Quién puede administrar a quién. Lo usan el servidor (para decidir) y la pantalla (para explicar).

export interface Actor {
  id: string;
  role: string;
  permissions: Permiso[];
  agencias: string[];
  area?: string | null;
}

export interface PersonaAdministrada {
  id: string;
  role: string;
  status: string;
  agencias: string[];
  area?: string | null;
}

/** Dirección: el puesto más alto, con permiso sobre todo el personal. Administra a cualquiera. */
export const esDireccion = (a: Actor) => rol(a.role).nivel === NIVEL_MAXIMO && a.permissions.includes('usuarios.gestionar');
/** Administra personal de todas las agencias (Dirección y gerentes generales). */
export const alcanceTotal = (a: Actor) => a.permissions.includes('usuarios.gestionar');
/** Administra personal (de sus agencias o de todas). */
export const administraPersonal = (a: Actor) => alcanceTotal(a) || a.permissions.includes('usuarios.agencia');

/** Puestos que puede dar: los que están por debajo del suyo (Dirección, todos). */
export function rolesQuePuedeAsignar(a: Actor): DatosRol[] {
  if (esDireccion(a)) return ROLES;
  if (!administraPersonal(a)) return [];
  return ROLES.filter((r) => r.nivel < nivelRol(a.role));
}

/** Líneas que puede asignar: un gerente de nuevos solo pone personal de nuevos. */
export function lineasQuePuedeAsignar(a: Actor): (Linea | null)[] {
  if (esDireccion(a) || !esLinea(a.area)) return [null, 'nuevo', 'seminuevo'];
  return [a.area];
}

/** Permisos que puede dar o quitar. */
export function puedeDarPermiso(a: Actor, p: Permiso): boolean {
  if (esDireccion(a)) return true;
  if (!a.permissions.includes(p)) return false;
  // Ver a todo el personal y crear agencias solo lo da Dirección.
  if (p === 'usuarios.gestionar' || p === 'agencias.gestionar') return false;
  // Administrar personal de agencia (hacer a alguien gerente) solo lo dan del gerente de agencia para arriba.
  if (p === 'usuarios.agencia') return nivelRol(a.role) >= nivelRol('gerente');
  return true;
}

/** null = puede administrar a esa persona; texto = por qué no. */
export function motivoNoAdministrar(a: Actor, p: PersonaAdministrada): string | null {
  if (!administraPersonal(a)) return 'No tienes permiso para administrar personal.';
  if (esDireccion(a)) return null;
  if (p.id === a.id) return 'No puedes cambiar tu propio puesto. Pídeselo a quien esté arriba de ti.';
  if (p.status !== 'pendiente' && nivelRol(p.role) >= nivelRol(a.role)) {
    const arriba = ROLES.filter((r) => r.nivel > nivelRol(p.role) && r.nivel > 1)
      .map((r) => (r.clave === 'director' ? 'Dirección' : `un ${r.nombre.toLowerCase()}`))
      .reverse();
    const quien = arriba.length > 1 ? `${arriba.slice(0, -1).join(', ')} o ${arriba[arriba.length - 1]}` : (arriba[0] ?? 'Dirección');
    const aQuien = p.role === 'director' ? 'alguien de Dirección' : `un ${nombreRol(p.role).toLowerCase()}`;
    return `A ${aQuien} solo lo cambia ${quien}.`;
  }
  if (!alcanceTotal(a) && p.status === 'pendiente' && p.agencias.length && !p.agencias.some((x) => a.agencias.includes(x))) {
    return 'La solicitud es para otra agencia: la aprueba su gerente o alguien de más arriba.';
  }
  // Un gerente de nuevos (o de seminuevos) solo manda sobre la gente de su línea.
  // Quien trabaja en las dos líneas lo administra el gerente de la agencia o alguien de más arriba.
  if (esLinea(a.area) && p.status !== 'pendiente' && p.area !== a.area) {
    return esLinea(p.area)
      ? `Es personal de ${nombreLinea(p.area).toLowerCase()}: lo administra su gerente de ${nombreLinea(p.area).toLowerCase()}, el gerente de la agencia o alguien de más arriba.`
      : 'Trabaja en nuevos y seminuevos: lo administra el gerente de la agencia o alguien de más arriba.';
  }
  return null;
}
