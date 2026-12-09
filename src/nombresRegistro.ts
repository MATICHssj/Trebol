// Nombres de cada tipo de entrada del registro de actividad (pantalla y Excel).
export const TIPO_REGISTRO: Record<string, string> = {
  creado: 'Alta',
  eliminado: 'Baja',
  restaurado: 'Devuelto al inventario',
  salida: 'Salida',
  llegada: 'Llegada',
  cancelado: 'Traslado cancelado',
  traspaso: 'Traspaso',
  editado: 'Cambio de datos',
  estado: 'Cambio de estado',
  ubicacion: 'Corrección de ubicación',
  catalogo: 'Catálogo',
  reporte: 'Aviso de ubicación',
  conteo: 'Conteo de patio',
  personal: 'Personal',
};
export const nombreTipoRegistro = (t: string) => TIPO_REGISTRO[t] ?? t;
