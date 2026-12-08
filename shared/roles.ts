// Puestos del grupo. Cada uno trae permisos base; quien administra puede ajustarlos a la medida.
import { TODOS_LOS_PERMISOS, type Permiso } from './permisos';

export type Rol = 'director' | 'gerente' | 'valuador' | 'vendedor' | 'patio';

export const ROLES: { clave: Rol; nombre: string; detalle: string; nivel: number; permisos: Permiso[] }[] = [
  {
    clave: 'director',
    nombre: 'Dirección',
    detalle: 'Ve y administra todo el grupo, incluidos los gerentes.',
    nivel: 3,
    permisos: TODOS_LOS_PERMISOS,
  },
  {
    clave: 'gerente',
    nombre: 'Gerente de agencia',
    detalle: 'Administra el personal y el inventario de sus agencias.',
    nivel: 2,
    permisos: ['carros.agregar', 'carros.editar', 'carros.eliminar', 'carros.mover', 'reportes.resolver', 'catalogo.gestionar', 'exportar', 'usuarios.agencia'],
  },
  {
    clave: 'valuador',
    nombre: 'Valuador',
    detalle: 'Da de alta los carros y actualiza sus datos.',
    nivel: 1,
    permisos: ['carros.agregar', 'carros.editar', 'carros.mover'],
  },
  {
    clave: 'vendedor',
    nombre: 'Asesor de ventas',
    detalle: 'Busca carros, los mueve y confirma llegadas.',
    nivel: 1,
    permisos: ['carros.mover'],
  },
  {
    clave: 'patio',
    nombre: 'Patio y traslados',
    detalle: 'Mueve carros entre agencias y talleres y confirma llegadas.',
    nivel: 1,
    permisos: ['carros.mover'],
  },
];

export const esRol = (x: unknown): x is Rol => typeof x === 'string' && ROLES.some((r) => r.clave === x);
export const rol = (x: string | null | undefined) => ROLES.find((r) => r.clave === x) ?? ROLES[3];
export const nombreRol = (x: string | null | undefined) => rol(x).nombre;
export const nivelRol = (x: string | null | undefined) => rol(x).nivel;
