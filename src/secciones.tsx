// Todas las pantallas de la app, por grupo y con quién las ve. De aquí salen el menú de la computadora, «Más» en el celular y
// las pestañas del celular.
import {
  ArrowRightLeft, BadgeDollarSign, Bell, Contact, Database, LifeBuoy, ShieldAlert, Calculator, CalendarDays, CircleDollarSign, DoorOpen, Settings2, SprayCan, TrendingUp, CarFront, ClipboardCheck, ClipboardList, Download, FileSpreadsheet, FileText, History, House, KeyRound,
  LayoutDashboard, ListChecks, Map as IconoMapa, MoonStar, PackageCheck, Plus, QrCode, Route, ScanLine, ShieldCheck, User, Users, Wrench, type LucideIcon,
} from 'lucide-react';
import type { Permiso } from '../shared/permisos';
import { MODULO_DE_RUTA } from '../shared/control';
import { administraPersonal, alcanceTotal } from '../shared/roles';
import { tipoMesa, type TipoMesa } from '../shared/mesa';
import type { Yo } from './sesion';

export type GrupoSeccion = 'autos' | 'ventas' | 'patio' | 'equipo' | 'control' | 'cuenta';
export const GRUPOS: { clave: GrupoSeccion; nombre: string }[] = [
  { clave: 'autos', nombre: 'Autos' },
  { clave: 'ventas', nombre: 'Ventas y clientes' },
  { clave: 'patio', nombre: 'Patio y taller' },
  { clave: 'equipo', nombre: 'Equipo' },
  { clave: 'control', nombre: 'Control' },
  { clave: 'cuenta', nombre: 'Tu cuenta' },
];

export interface Seccion {
  a: string;
  nombre: string;
  /** Nombre para las pestañas del celular, si el largo no cabe */
  corto?: string;
  icono: LucideIcon;
  grupo: GrupoSeccion;
  /** También se marca en el menú cuando la dirección empieza así */
  activoEn?: string;
  ve?: (yo: Yo) => boolean;
}

const tiene = (...p: Permiso[]) => (yo: Yo) => p.some((x) => yo.permissions.includes(x));
/** Quien vende o es gerente ve los datos de los clientes (igual que en el servidor). */
export const veClientes = (yo: Yo) => yo.permissions.includes('carros.vender') || administraPersonal(yo);
/** A quien solo cuida la salida no se le enseña lo que no usa */
const esMesa = (...t: TipoMesa[]) => (yo: Yo) => t.includes(tipoMesa(yo));
const opera = (yo: Yo) => !esMesa('vigilancia', 'preparacion', 'taller')(yo);
const valua = (yo: Yo) => yo.permissions.includes('carros.agregar') && yo.area !== 'nuevo';

export const SECCIONES: Seccion[] = [
  { a: '/buscar', nombre: 'Inventario', corto: 'Autos', icono: CarFront, grupo: 'autos' },
  { a: '/agencia/mia', nombre: 'Mi agencia', icono: House, grupo: 'autos', activoEn: '/agencia', ve: opera },
  { a: '/escanear', nombre: 'Escanear auto', corto: 'Escanear', icono: ScanLine, grupo: 'autos' },
  { a: '/movimientos', nombre: 'Traslados', icono: Route, grupo: 'autos', ve: opera },
  { a: '/ubicaciones', nombre: 'Agencias y talleres', icono: IconoMapa, grupo: 'autos', ve: opera },
  { a: '/carros/nuevo', nombre: 'Agregar carro', corto: 'Agregar', icono: Plus, grupo: 'autos', ve: tiene('carros.agregar', 'carros.vender') },
  { a: '/importar', nombre: 'Cargar desde Excel', icono: FileSpreadsheet, grupo: 'autos', ve: tiene('carros.agregar') },
  { a: '/etiquetas', nombre: 'Imprimir etiquetas', icono: QrCode, grupo: 'autos', ve: tiene('carros.agregar', 'carros.mover', 'carros.vender') },

  { a: '/prospectos', nombre: 'Clientes', icono: Contact, grupo: 'ventas', ve: veClientes },
  { a: '/citas', nombre: 'Citas y pruebas', corto: 'Citas', icono: CalendarDays, grupo: 'ventas', ve: veClientes },
  { a: '/cotizaciones', nombre: 'Cotizaciones', icono: Calculator, grupo: 'ventas', ve: veClientes },
  { a: '/avaluos', nombre: 'Avalúos', icono: ClipboardCheck, grupo: 'ventas', ve: (yo) => veClientes(yo) || valua(yo) },
  { a: '/buscar?estado=por_entregar', nombre: 'Por entregar', icono: PackageCheck, grupo: 'ventas', ve: veClientes },

  { a: '/llaves', nombre: 'Llaves y lugares', corto: 'Llaves', icono: KeyRound, grupo: 'patio', ve: opera },
  { a: '/solicitudes', nombre: 'Pedidos entre agencias', corto: 'Pedidos', icono: ArrowRightLeft, grupo: 'autos', ve: tiene('carros.mover', 'carros.vender', 'reportes.resolver') },
  { a: '/danos', nombre: 'Golpes y daños', icono: ShieldAlert, grupo: 'patio', ve: (yo) => opera(yo) || esMesa('preparacion')(yo) },
  { a: '/caseta', nombre: 'Caseta', icono: DoorOpen, grupo: 'patio', ve: (yo) => opera(yo) && yo.permissions.includes('caseta.revisar') },
  { a: '/preparacion', nombre: 'Preparación', icono: SprayCan, grupo: 'patio', ve: (yo) => opera(yo) || esMesa('preparacion')(yo) },
  { a: '/taller', nombre: 'Taller', icono: Wrench, grupo: 'patio', ve: (yo) => opera(yo) || esMesa('taller')(yo) },
  { a: '/papeles', nombre: 'Papeles', icono: FileText, grupo: 'patio', ve: tiene('carros.editar') },
  { a: '/conteo/mia', nombre: 'Conteo de patio', icono: ListChecks, grupo: 'patio', activoEn: '/conteo', ve: tiene('carros.mover') },

  { a: '/guardias', nombre: 'Guardias', icono: MoonStar, grupo: 'equipo', ve: (yo) => !esMesa('taller')(yo) },
  { a: '/personal', nombre: 'Personal', icono: Users, grupo: 'equipo', ve: tiene('usuarios.gestionar', 'usuarios.agencia') },
  { a: '/permisos', nombre: '¿Quién puede hacer qué?', icono: ShieldCheck, grupo: 'equipo', ve: administraPersonal },

  { a: '/ventas', nombre: 'Reporte de ventas', corto: 'Ventas', icono: BadgeDollarSign, grupo: 'control', ve: tiene('ventas.reporte') },
  { a: '/rotacion', nombre: 'Autos parados', icono: CircleDollarSign, grupo: 'control', ve: tiene('costos.ver') },
  { a: '/resultados', nombre: 'Resultados', icono: TrendingUp, grupo: 'control', ve: administraPersonal },
  { a: '/resumen', nombre: 'Resumen general', icono: LayoutDashboard, grupo: 'control', ve: alcanceTotal },
  { a: '/panel', nombre: 'Administración', icono: ShieldCheck, grupo: 'control', ve: tiene('usuarios.gestionar', 'usuarios.agencia', 'agencias.gestionar') },
  { a: '/altas-bajas', nombre: 'Altas y bajas', icono: ClipboardList, grupo: 'control', ve: tiene('usuarios.gestionar', 'usuarios.agencia', 'carros.eliminar') },
  { a: '/actividad', nombre: 'Registro de actividad', icono: History, grupo: 'control', ve: administraPersonal },

  { a: '/configuracion', nombre: 'Configuración', icono: Settings2, grupo: 'control', ve: alcanceTotal },

  { a: '/datos', nombre: 'Datos y seguridad', corto: 'Datos', icono: Database, grupo: 'control', ve: alcanceTotal },

  { a: '/ayuda', nombre: 'Ayuda', icono: LifeBuoy, grupo: 'cuenta' },
  { a: '/avisos', nombre: 'Avisos', icono: Bell, grupo: 'cuenta' },
  { a: '/cuenta', nombre: 'Mi cuenta y contraseña', icono: User, grupo: 'cuenta' },
  { a: '/instalar', nombre: 'Instalar la app', icono: Download, grupo: 'cuenta' },
];

export const seccionesDe = (yo: Yo | null) => 
  yo ? SECCIONES.filter((s) => (!s.ve || s.ve(yo)) && !yo.apagados.includes(MODULO_DE_RUTA[s.a.split(/[/?]/)[1]] ?? '')) : [];

/** El menú de cada puesto: primero lo de todos los días. Lo demás queda en «Más herramientas». */
type Puesto = TipoMesa | 'direccion';
/** Dirección y gerencia general ven el resumen de cada agencia; lo demás les queda guardado. */
const puestoDe = (yo: Yo): Puesto => (tipoMesa(yo) === 'gerencia' && alcanceTotal(yo) ? 'direccion' : tipoMesa(yo));
const MENU: Record<Puesto, string[]> = {
  ventas: ['/prospectos', '/citas', '/buscar', '/cotizaciones', '/avaluos', '/buscar?estado=por_entregar', '/solicitudes', '/preparacion', '/etiquetas', '/guardias'],
  avaluos: ['/avaluos', '/preparacion', '/taller', '/papeles', '/buscar', '/llaves', '/etiquetas', '/guardias'],
  patio: ['/movimientos', '/llaves', '/conteo/mia', '/preparacion', '/buscar', '/danos', '/caseta', '/guardias'],
  vigilancia: ['/buscar', '/guardias', '/avisos', '/ayuda'],
  preparacion: ['/preparacion', '/buscar', '/danos', '/guardias', '/avisos', '/ayuda'],
  taller: ['/taller', '/buscar', '/avisos', '/ayuda'],
  gerencia: ['/ventas', '/personal', '/buscar', '/rotacion', '/preparacion', '/taller', '/solicitudes', '/guardias'],
  direccion: ['/ventas', '/buscar', '/personal', '/ubicaciones', '/datos'],
};
/** Las pestañas de en medio en el celular: revisiones rápidas. */
const PESTANAS: Record<Puesto, string[]> = {
  ventas: ['/prospectos', '/buscar', '/citas'],
  avaluos: ['/avaluos', '/preparacion', '/buscar'],
  patio: ['/escanear', '/movimientos', '/llaves'],
  vigilancia: ['/buscar', '/guardias'],
  preparacion: ['/preparacion', '/escanear', '/buscar'],
  taller: ['/taller', '/escanear', '/avisos'],
  gerencia: ['/ventas', '/personal', '/buscar'],
  direccion: ['/ventas', '/personal', '/buscar'],
};
const elegir = (yo: Yo, rutas: string[]) => {
  const todas = seccionesDe(yo);
  return rutas.map((r) => todas.find((s) => s.a === r)).filter((s): s is Seccion => !!s);
};
export const menuDe = (yo: Yo | null) => (yo ? elegir(yo, MENU[puestoDe(yo)]) : []);
export const pestanasDe = (yo: Yo | null) => (yo ? elegir(yo, PESTANAS[puestoDe(yo)]) : []);

/** Lo que cada puesto abre a diario: los iconos grandes del inicio. */
const ACCESOS: Record<Puesto, string[]> = {
  ventas: ['/buscar', '/prospectos', '/citas', '/cotizaciones', '/avaluos', '/buscar?estado=por_entregar', '/solicitudes', '/guardias'],
  avaluos: ['/avaluos', '/carros/nuevo', '/buscar', '/preparacion', '/taller', '/papeles', '/llaves', '/guardias'],
  patio: ['/movimientos', '/llaves', '/conteo/mia', '/buscar', '/preparacion', '/danos', '/etiquetas', '/guardias'],
  vigilancia: ['/buscar', '/guardias', '/avisos', '/ayuda'],
  preparacion: ['/escanear', '/buscar', '/danos', '/guardias'],
  taller: ['/taller', '/escanear', '/buscar', '/avisos'],
  gerencia: ['/ventas', '/personal', '/buscar', '/rotacion', '/preparacion', '/taller', '/solicitudes', '/guardias'],
  direccion: ['/ventas', '/personal', '/buscar', '/ubicaciones'],
};
export const accesosDe = (yo: Yo | null) => (yo ? elegir(yo, ACCESOS[puestoDe(yo)]) : []);

const COLOR: Record<string, string> = {
  '/solicitudes': 'bg-violet-700 text-white',
  '/etiquetas': 'bg-slate-200 text-slate-800',
  '/buscar': 'bg-marca-700 text-white',
  '/escanear': 'bg-oro-400 text-marca-950',
  '/ubicaciones': 'bg-marca-900 text-oro-300',
  '/movimientos': 'bg-violet-100 text-violet-800',
  '/carros/nuevo': 'bg-exito-500 text-white',
  '/prospectos': 'bg-exito-600 text-white',
  '/citas': 'bg-marca-700 text-white',
  '/cotizaciones': 'bg-marca-100 text-marca-800',
  '/avaluos': 'bg-oro-100 text-slate-900',
  '/buscar?estado=por_entregar': 'bg-exito-100 text-exito-800',
  '/llaves': 'bg-oro-100 text-slate-900',
  '/danos': 'bg-red-100 text-red-700',
  '/preparacion': 'bg-violet-100 text-violet-800',
  '/taller': 'bg-orange-100 text-orange-800',
  '/papeles': 'bg-slate-200 text-slate-800',
  '/conteo/mia': 'bg-sky-600 text-white',
  '/guardias': 'bg-marca-900 text-oro-300',
  '/personal': 'bg-oro-400 text-marca-950',
  '/ventas': 'bg-exito-500 text-white',
  '/rotacion': 'bg-oro-100 text-slate-900',
  '/ayuda': 'bg-exito-100 text-exito-800',
  '/avisos': 'bg-marca-100 text-marca-800',
};
export const colorDe = (a: string) => COLOR[a] ?? 'bg-marca-100 text-marca-800';
