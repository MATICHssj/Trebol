// Permisos "a la medida": el admin marca casillas por usuario.
export const PERMISOS = [
  { clave: 'carros.agregar', nombre: 'Agregar carros', detalle: 'Dar de alta carros (nuevos o seminuevos) en el inventario' },
  { clave: 'carros.editar', nombre: 'Editar carros', detalle: 'Cambiar datos, precio, estado y fotos' },
  { clave: 'carros.eliminar', nombre: 'Eliminar carros', detalle: 'Quitar carros del inventario' },
  {
    clave: 'carros.vender',
    nombre: 'Apartar y vender',
    detalle: 'Marcar carros como apartados (para qué cliente y hasta cuándo), vendidos o de nuevo disponibles, y poner precio a los de su agencia. Vale para nuevos y seminuevos, sea cual sea su línea',
  },
  { clave: 'carros.mover', nombre: 'Mover carros', detalle: 'Registrar salidas y confirmar llegadas a su propia agencia' },
  { clave: 'caseta.revisar', nombre: 'Revisar salidas en caseta', detalle: 'Escanear cada auto que sale y dejar anotado si tenía registro o se detuvo' },
  { clave: 'autos.preparar', nombre: 'Lavar y preparar autos', detalle: 'Marcar cuándo queda cada etapa de los autos de su agencia: mecánica, pintura, lavado y fotos' },
  { clave: 'taller.trabajar', nombre: 'Trabajar en el taller', detalle: 'Ver las órdenes de su taller, marcar lo que ya se hizo, cambiar la fecha prometida y avisar que el auto quedó. No ve precios, ventas ni clientes' },
  {
    clave: 'carros.confirmar_todas',
    nombre: 'Confirmar llegadas en cualquier agencia',
    detalle: 'Sin este permiso, solo quien está en la agencia que recibe puede confirmar que el carro llegó',
  },
  { clave: 'reportes.resolver', nombre: 'Resolver reportes de ubicación', detalle: 'Corregir dónde está un carro cuando alguien avisa que lo vio en otro lugar' },
  { clave: 'catalogo.gestionar', nombre: 'Ficha del QR', detalle: 'Elegir qué ve quien escanea un auto: mostrarlo u ocultarlo, precio de oferta, promoción y descripción' },
  { clave: 'costos.ver', nombre: 'Costos y ganancia', detalle: 'Ver y anotar en cuánto se compró cada auto, sus gastos y cuánto se gana. Solo de sus agencias y su línea' },
  { clave: 'ventas.reporte', nombre: 'Reporte de ventas', detalle: 'Ver las ventas por mes, agencia y asesor, y descargarlas en Excel. Solo de sus agencias y su línea' },
  { clave: 'exportar', nombre: 'Exportar a Excel', detalle: 'Descargar el inventario como hoja de cálculo' },
  { clave: 'agencias.gestionar', nombre: 'Gestionar agencias', detalle: 'Agregar, editar y quitar agencias, talleres y bodegas' },
  { clave: 'usuarios.agencia', nombre: 'Personal de sus agencias', detalle: 'Aprobar cuentas y dar o quitar puestos más bajos que el suyo al personal de sus agencias (gerentes)' },
  { clave: 'usuarios.gestionar', nombre: 'Personal de todas las agencias', detalle: 'Administrar al personal de todo el grupo con un puesto más bajo que el suyo (gerente general y Dirección)' },
] as const;

export type Permiso = (typeof PERMISOS)[number]['clave'];

export const TODOS_LOS_PERMISOS: Permiso[] = PERMISOS.map((p) => p.clave);

/** Permisos sugeridos al aprobar una cuenta nueva. */
export const PERMISOS_BASICOS: Permiso[] = ['carros.mover', 'caseta.revisar'];

export function esPermiso(x: unknown): x is Permiso {
  return typeof x === 'string' && (TODOS_LOS_PERMISOS as string[]).includes(x);
}
