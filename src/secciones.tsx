// Todas las pantallas de la app, por grupo y con quién las ve. De aquí salen el menú de la computadora, «Más» en el celular y
// los accesos rápidos del inicio.
import {
  ArrowRightLeft, BadgeDollarSign, Bell, Contact, Database, LifeBuoy, ShieldAlert, Calculator, CalendarDays, CircleDollarSign, DoorOpen, Settings2, SprayCan, TrendingUp, CarFront, ClipboardCheck, ClipboardList, Download, FileSpreadsheet, FileText, History, House, KeyRound,
  LayoutDashboard, ListChecks, Map as IconoMapa, MoonStar, PackageCheck, Plus, QrCode, Route, ScanLine, ShieldCheck, User, Users, Wrench, type LucideIcon,
} from 'lucide-react';
import type { Permiso } from '../shared/permisos';
import { MODULO_DE_RUTA } from '../shared/control';
import { administraPersonal, alcanceTotal } from '../shared/roles';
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
  icono: LucideIcon;
  grupo: GrupoSeccion;
  /** También se marca en el menú cuando la dirección empieza así */
  activoEn?: string;
  /** Color del botón en el inicio */
  color: string;
  ve?: (yo: Yo) => boolean;
}

const tiene = (...p: Permiso[]) => (yo: Yo) => p.some((x) => yo.permissions.includes(x));
/** Quien vende o es gerente ve los datos de los clientes (igual que en el servidor). */
export const veClientes = (yo: Yo) => yo.permissions.includes('carros.vender') || administraPersonal(yo);
const valua = (yo: Yo) => yo.permissions.includes('carros.agregar') && yo.area !== 'nuevo';

export const SECCIONES: Seccion[] = [
  { a: '/buscar', nombre: 'Inventario', icono: CarFront, grupo: 'autos', color: 'bg-marca-700 text-white' },
  { a: '/agencia/mia', nombre: 'Mi agencia', icono: House, grupo: 'autos', activoEn: '/agencia', color: 'bg-marca-100 text-marca-800' },
  { a: '/escanear', nombre: 'Escanear QR', icono: ScanLine, grupo: 'autos', color: 'bg-slate-800 text-white' },
  { a: '/movimientos', nombre: 'Movimientos', icono: Route, grupo: 'autos', color: 'bg-violet-100 text-violet-800' },
  { a: '/ubicaciones', nombre: 'Agencias y talleres', icono: IconoMapa, grupo: 'autos', color: 'bg-sky-100 text-sky-800' },
  { a: '/carros/nuevo', nombre: 'Agregar carro', icono: Plus, grupo: 'autos', color: 'bg-exito-500 text-white', ve: tiene('carros.agregar') },
  { a: '/importar', nombre: 'Cargar desde Excel', icono: FileSpreadsheet, grupo: 'autos', color: 'bg-exito-100 text-exito-800', ve: tiene('carros.agregar') },
  { a: '/etiquetas', nombre: 'Imprimir etiquetas', icono: QrCode, grupo: 'autos', color: 'bg-slate-200 text-slate-800' },

  { a: '/prospectos', nombre: 'Seguimiento de clientes', icono: Contact, grupo: 'ventas', color: 'bg-exito-600 text-white', ve: veClientes },
  { a: '/citas', nombre: 'Citas y pruebas', icono: CalendarDays, grupo: 'ventas', color: 'bg-marca-700 text-white', ve: veClientes },
  { a: '/cotizaciones', nombre: 'Cotizaciones', icono: Calculator, grupo: 'ventas', color: 'bg-marca-100 text-marca-800', ve: veClientes },
  { a: '/avaluos', nombre: 'Avalúos', icono: ClipboardCheck, grupo: 'ventas', color: 'bg-oro-100 text-slate-900', ve: (yo) => veClientes(yo) || valua(yo) },
  { a: '/buscar?estado=por_entregar', nombre: 'Por entregar', icono: PackageCheck, grupo: 'ventas', color: 'bg-exito-100 text-exito-800', ve: veClientes },

  { a: '/llaves', nombre: 'Llaves y lugares', icono: KeyRound, grupo: 'patio', color: 'bg-oro-100 text-slate-900' },
  { a: '/solicitudes', nombre: 'Pedidos entre agencias', icono: ArrowRightLeft, grupo: 'autos', color: 'bg-violet-700 text-white', ve: tiene('carros.mover', 'carros.vender', 'reportes.resolver') },
  { a: '/danos', nombre: 'Golpes y daños', icono: ShieldAlert, grupo: 'patio', color: 'bg-red-100 text-red-700' },
  { a: '/caseta', nombre: 'Caseta', icono: DoorOpen, grupo: 'patio', color: 'bg-red-700 text-white', ve: tiene('caseta.revisar') },
  { a: '/preparacion', nombre: 'Preparación', icono: SprayCan, grupo: 'patio', color: 'bg-violet-100 text-violet-800' },
  { a: '/taller', nombre: 'Taller', icono: Wrench, grupo: 'patio', color: 'bg-orange-100 text-orange-800' },
  { a: '/papeles', nombre: 'Papeles', icono: FileText, grupo: 'patio', color: 'bg-slate-200 text-slate-800', ve: tiene('carros.editar') },
  { a: '/conteo/mia', nombre: 'Conteo de patio', icono: ListChecks, grupo: 'patio', activoEn: '/conteo', color: 'bg-sky-600 text-white', ve: tiene('carros.mover') },

  { a: '/guardias', nombre: 'Guardias', icono: MoonStar, grupo: 'equipo', color: 'bg-marca-900 text-oro-300' },
  { a: '/personal', nombre: 'Personal', icono: Users, grupo: 'equipo', color: 'bg-oro-400 text-marca-950', ve: tiene('usuarios.gestionar', 'usuarios.agencia') },
  { a: '/permisos', nombre: '¿Quién puede hacer qué?', icono: ShieldCheck, grupo: 'equipo', color: 'bg-slate-200 text-slate-800' },

  { a: '/ventas', nombre: 'Reporte de ventas', icono: BadgeDollarSign, grupo: 'control', color: 'bg-exito-500 text-white', ve: tiene('ventas.reporte') },
  { a: '/rotacion', nombre: 'Rotación y costo', icono: CircleDollarSign, grupo: 'control', color: 'bg-oro-100 text-slate-900', ve: tiene('costos.ver') },
  { a: '/resultados', nombre: 'Resultados', icono: TrendingUp, grupo: 'control', color: 'bg-exito-100 text-exito-800', ve: administraPersonal },
  { a: '/resumen', nombre: 'Resumen general', icono: LayoutDashboard, grupo: 'control', color: 'bg-slate-200 text-slate-700' },
  { a: '/panel', nombre: 'Panel de administración', icono: ShieldCheck, grupo: 'control', color: 'bg-marca-900 text-oro-300', ve: tiene('usuarios.gestionar', 'usuarios.agencia', 'agencias.gestionar') },
  { a: '/altas-bajas', nombre: 'Altas y bajas', icono: ClipboardList, grupo: 'control', color: 'bg-red-100 text-red-700', ve: tiene('usuarios.gestionar', 'usuarios.agencia', 'carros.eliminar') },
  { a: '/actividad', nombre: 'Registro de actividad', icono: History, grupo: 'control', color: 'bg-slate-800 text-oro-300' },

  { a: '/configuracion', nombre: 'Configuración', icono: Settings2, grupo: 'control', color: 'bg-slate-200 text-slate-800', ve: alcanceTotal },

  { a: '/datos', nombre: 'Respaldo y privacidad', icono: Database, grupo: 'control', color: 'bg-slate-200 text-slate-800', ve: alcanceTotal },

  { a: '/ayuda', nombre: 'Ayuda', icono: LifeBuoy, grupo: 'cuenta', color: 'bg-exito-100 text-exito-800' },
  { a: '/avisos', nombre: 'Avisos', icono: Bell, grupo: 'cuenta', color: 'bg-marca-100 text-marca-800' },
  { a: '/cuenta', nombre: 'Mi cuenta y contraseña', icono: User, grupo: 'cuenta', color: 'bg-slate-200 text-slate-700' },
  { a: '/instalar', nombre: 'Instalar la app', icono: Download, grupo: 'cuenta', color: 'bg-slate-200 text-slate-700' },
];

export const seccionesDe = (yo: Yo | null) => 
  yo ? SECCIONES.filter((s) => (!s.ve || s.ve(yo)) && !yo.apagados.includes(MODULO_DE_RUTA[s.a.split(/[/?]/)[1]] ?? '')) : [];

/** Lo que más usa cada puesto, para el inicio. Se completa con lo que sigue hasta llenar los renglones. */
const PRIMERO: Record<string, string[]> = {
  vendedor: ['/buscar', '/prospectos', '/citas', '/cotizaciones', '/buscar?estado=por_entregar', '/avaluos', '/escanear', '/guardias', '/llaves'],
  valuador: ['/avaluos', '/preparacion', '/taller', '/papeles', '/carros/nuevo', '/buscar', '/escanear', '/llaves', '/guardias'],
  patio: ['/escanear', '/llaves', '/movimientos', '/conteo/mia', '/preparacion', '/caseta', '/buscar', '/taller'],
  caseta: ['/caseta', '/escanear', '/buscar', '/movimientos', '/llaves', '/guardias'],
  gerente: ['/buscar', '/agencia/mia', '/prospectos', '/rotacion', '/preparacion', '/ventas', '/resultados', '/panel'],
};
export function accesosDe(yo: Yo | null, n = 8): Seccion[] {
  if (!yo) return [];
  const todas = seccionesDe(yo).filter((s) => s.grupo !== 'cuenta');
  const primero = PRIMERO[yo.role] ?? PRIMERO.gerente;
  const orden = (s: Seccion) => (primero.includes(s.a) ? primero.indexOf(s.a) : 100);
  return [...todas].sort((a, b) => orden(a) - orden(b)).slice(0, n);
}
