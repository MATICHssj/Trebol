import { bonosDe, comisionDe, type ReglaComision } from '../shared/comisiones';
import writeExcelFile, { mapObjectsToDataRows, type Column } from 'write-excel-file/browser';
import type { Carro, EntradaRegistro, Venta } from '../shared/tipos';
import { api } from './api';
import { guardarArchivo } from './descargar';
import { nombreTipoRegistro } from './nombresRegistro';
import { nombreEstado } from './util';

interface FilaMovimiento {
  started_at: string;
  closed_at: string | null;
  status: string;
  notes: string | null;
  close_notes: string | null;
  brand: string;
  model: string;
  year: number | null;
  plates: string | null;
  vin: string | null;
  stock_number: string | null;
  from_name: string | null;
  to_name: string | null;
  driver: string | null;
  started_by: string | null;
  closed_by: string | null;
}

const ESTADO_MOV: Record<string, string> = { transito: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado' };
const encabezado = (value: string) => ({ value, fontWeight: 'bold' as const, backgroundColor: '#D3EFDD' });
const fechaExcel = (iso: string | null) => (iso ? new Date(iso) : null);

const columnasInventario = [
  { header: encabezado('Ubicación'), width: 22, value: (c: Carro) => (c.transito ? `En camino a ${c.transito.to_agency_name}` : (c.agency_name ?? '')) },
  { header: encabezado('Es de'), width: 18, value: (c: Carro) => c.home_agency_name ?? '' },
  { header: encabezado('Tipo'), width: 11, value: (c: Carro) => (c.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo') },
  { header: encabezado('Estado'), width: 12, value: (c: Carro) => nombreEstado(c.status) },
  { header: encabezado('Marca'), width: 14, value: (c: Carro) => c.brand },
  { header: encabezado('Modelo'), width: 16, value: (c: Carro) => c.model },
  { header: encabezado('Versión'), width: 18, value: (c: Carro) => c.version ?? '' },
  { header: encabezado('Año'), width: 7, type: Number, value: (c: Carro) => c.year ?? undefined },
  { header: encabezado('Color'), width: 11, value: (c: Carro) => c.color ?? '' },
  { header: encabezado('Kilometraje'), width: 12, type: Number, format: '#,##0', value: (c: Carro) => c.mileage ?? undefined },
  { header: encabezado('Transmisión'), width: 12, value: (c: Carro) => c.transmission ?? '' },
  { header: encabezado('Precio'), width: 13, type: Number, format: '$#,##0', value: (c: Carro) => c.price ?? undefined },
  { header: encabezado('No. inventario'), width: 14, value: (c: Carro) => c.stock_number ?? '' },
  { header: encabezado('Placas'), width: 12, value: (c: Carro) => c.plates ?? '' },
  { header: encabezado('VIN'), width: 20, value: (c: Carro) => c.vin ?? '' },
  { header: encabezado('Lo lleva'), width: 18, value: (c: Carro) => c.transito?.driver_name ?? '' },
  { header: encabezado('Notas'), width: 40, value: (c: Carro) => c.notes ?? '' },
  { header: encabezado('Última actualización'), width: 20, type: Date, format: 'dd/mm/yyyy hh:mm', value: (c: Carro) => fechaExcel(c.updated_at) ?? undefined },
] as Column<Carro>[];

const columnasMovimientos = [
  { header: encabezado('Salida'), width: 18, type: Date, format: 'dd/mm/yyyy hh:mm', value: (m: FilaMovimiento) => fechaExcel(m.started_at) ?? undefined },
  { header: encabezado('Carro'), width: 26, value: (m: FilaMovimiento) => `${m.brand} ${m.model} ${m.year ?? ''}`.trim() },
  { header: encabezado('Placas'), width: 12, value: (m: FilaMovimiento) => m.plates ?? '' },
  { header: encabezado('No. inventario'), width: 14, value: (m: FilaMovimiento) => m.stock_number ?? '' },
  { header: encabezado('De'), width: 20, value: (m: FilaMovimiento) => m.from_name ?? '' },
  { header: encabezado('A'), width: 20, value: (m: FilaMovimiento) => m.to_name ?? '' },
  { header: encabezado('Lo llevó'), width: 18, value: (m: FilaMovimiento) => m.driver ?? '' },
  { header: encabezado('Registró salida'), width: 18, value: (m: FilaMovimiento) => m.started_by ?? '' },
  { header: encabezado('Estado'), width: 12, value: (m: FilaMovimiento) => ESTADO_MOV[m.status] ?? m.status },
  { header: encabezado('Cerrado'), width: 18, type: Date, format: 'dd/mm/yyyy hh:mm', value: (m: FilaMovimiento) => fechaExcel(m.closed_at) ?? undefined },
  { header: encabezado('Confirmó'), width: 18, value: (m: FilaMovimiento) => m.closed_by ?? '' },
  { header: encabezado('Notas'), width: 40, value: (m: FilaMovimiento) => [m.notes, m.close_notes].filter(Boolean).join(' / ') },
] as Column<FilaMovimiento>[];

/** Descarga el inventario completo y el historial de movimientos como .xlsx */
export async function exportarExcel() {
  const { carros, movimientos } = await api<{ carros: Carro[]; movimientos: FilaMovimiento[] }>('/exportar');

  const blob = await writeExcelFile([
    {
      sheet: 'Inventario',
      data: mapObjectsToDataRows(carros, columnasInventario),
      columns: columnasInventario,
      dateFormat: 'dd/mm/yyyy hh:mm',
    },
    {
      sheet: 'Movimientos',
      data: mapObjectsToDataRows(movimientos, columnasMovimientos),
      columns: columnasMovimientos,
      dateFormat: 'dd/mm/yyyy hh:mm',
    },
  ]).toBlob();

  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await guardarArchivo(`inventario-${hoy}.xlsx`, blob);
}


const columnasRegistro = [
  { header: encabezado('Fecha'), width: 18, type: Date, format: 'dd/mm/yyyy hh:mm', value: (e: EntradaRegistro) => fechaExcel(e.created_at) ?? undefined },
  { header: encabezado('Qué'), width: 20, value: (e: EntradaRegistro) => nombreTipoRegistro(e.tipo) },
  { header: encabezado('Quién'), width: 20, value: (e: EntradaRegistro) => e.user_name ?? '' },
  { header: encabezado('Carro'), width: 26, value: (e: EntradaRegistro) => e.car_label ?? '' },
  { header: encabezado('Tipo'), width: 11, value: (e: EntradaRegistro) => (e.condition === 'nuevo' ? 'Nuevo' : e.condition === 'seminuevo' ? 'Seminuevo' : '') },
  { header: encabezado('Persona'), width: 20, value: (e: EntradaRegistro) => e.persona_name ?? '' },
  { header: encabezado('Agencia'), width: 20, value: (e: EntradaRegistro) => e.agency_name ?? '' },
  { header: encabezado('Detalle'), width: 70, value: (e: EntradaRegistro) => e.message },
] as Column<EntradaRegistro>[];

/** Descarga el registro de actividad (con los filtros que se están viendo) como .xlsx */
export async function exportarRegistro(filtros: URLSearchParams, titulo: string) {
  const p = new URLSearchParams(filtros);
  p.set('limite', '500');
  const { entradas } = await api<{ entradas: EntradaRegistro[] }>(`/registro?${p}`);
  const blob = await writeExcelFile([
    { sheet: 'Registro', data: mapObjectsToDataRows(entradas, columnasRegistro), columns: columnasRegistro, dateFormat: 'dd/mm/yyyy hh:mm' },
  ]).toBlob();
  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await guardarArchivo(`registro-${titulo}-${hoy}.xlsx`, blob);
}

const dinero = (n: string, w: number, f: (v: Venta) => number | null) => ({ header: encabezado(n), width: w, type: Number, format: '$#,##0', value: (v: Venta) => f(v) ?? undefined });

/** Descarga las ventas del periodo: un renglón por auto y el total por asesor y agencia. */
export async function exportarVentas(ventas: Venta[], o: { costos: boolean; reglas: ReglaComision[]; ve: (parte: string) => boolean; mesDe: (v: Venta) => string }, desde: string, hasta: string) {
  const costos = o.costos && o.ve('c_ganancia');
  const paga = o.ve('c_comision');
  const comision = (v: Venta) => comisionDe(o.reglas, v);
  const ganancia = (v: Venta) => (v.sold_price !== null && v.cost !== null ? v.sold_price - v.cost - (v.gastos ?? 0) : null);
  const columnas = [
    { header: encabezado('Fecha'), width: 12, type: Date, format: 'dd/mm/yyyy', value: (v: Venta) => fechaExcel(v.sold_at) ?? undefined },
    { header: encabezado('Auto'), width: 26, value: (v: Venta) => v.label },
    { header: encabezado('Versión'), width: 16, value: (v: Venta) => v.version ?? '' },
    { header: encabezado('Color'), width: 11, value: (v: Venta) => v.color ?? '' },
    { header: encabezado('Tipo'), width: 11, value: (v: Venta) => (v.condition === 'nuevo' ? 'Nuevo' : 'Seminuevo') },
    { header: encabezado('No. inventario'), width: 14, value: (v: Venta) => v.stock_number ?? '' },
    ...(o.ve('c_agencia') ? [{ header: encabezado('Agencia'), width: 22, value: (v: Venta) => v.agency_name ?? '' }] : []),
    { header: encabezado('Asesor'), width: 20, value: (v: Venta) => v.seller_name ?? '' },
    { header: encabezado('Línea del asesor'), width: 16, value: (v: Venta) => (v.seller_area === 'nuevo' ? 'Nuevos' : v.seller_area ? 'Seminuevos' : 'Las dos') },
    ...(o.ve('c_cliente') ? [{ header: encabezado('Cliente'), width: 22, value: (v: Venta) => v.client ?? '' }] : []),
    dinero('Vendido en', 14, (v) => v.sold_price),
    ...(costos ? [dinero('Costo', 14, (v) => v.cost), dinero('Gastos', 12, (v) => v.gastos), dinero('Ganancia', 14, ganancia)] : []),
    ...(paga ? [dinero('Comisión', 14, comision)] : []),
    ...(o.ve('c_dias') ? [{ header: encabezado('Días en venderse'), width: 16, type: Number, value: (v: Venta) => v.dias }] : []),
  ] as Column<Venta>[];

  type Total = { nombre: string; ventas: Venta[] };
  const totales = (clave: (v: Venta) => string | null): Total[] => {
    const m = new Map<string, Venta[]>();
    for (const v of ventas) m.set(clave(v) ?? 'Sin anotar', [...(m.get(clave(v) ?? 'Sin anotar') ?? []), v]);
    return [...m].map(([nombre, l]) => ({ nombre, ventas: l })).sort((a, b) => b.ventas.length - a.ventas.length);
  };
  const suma = (l: Venta[], f: (v: Venta) => number | null) => l.reduce((s, v) => s + (f(v) ?? 0), 0);
  const bonos = bonosDe(o.reglas, ventas, o.mesDe);
  const columnasTotal = (n: string) =>
    [
      { header: encabezado(n), width: 26, value: (t: Total) => t.nombre },
      { header: encabezado('Vendidos'), width: 10, type: Number, value: (t: Total) => t.ventas.length },
      { header: encabezado('Monto'), width: 16, type: Number, format: '$#,##0', value: (t: Total) => suma(t.ventas, (v) => v.sold_price) },
      ...(costos ? [{ header: encabezado('Ganancia'), width: 16, type: Number, format: '$#,##0', value: (t: Total) => suma(t.ventas, ganancia) }] : []),
      ...(paga ? [{ header: encabezado('Comisión'), width: 14, type: Number, format: '$#,##0', value: (t: Total) => suma(t.ventas, comision) }] : []),
      ...(paga && n === 'Asesor' ? [{ header: encabezado('Bonos'), width: 12, type: Number, format: '$#,##0', value: (t: Total) => bonos.get(t.ventas[0].seller_id ?? '') ?? 0 }] : []),
      { header: encabezado('Días en promedio'), width: 16, type: Number, value: (t: Total) => Math.round(suma(t.ventas, (v) => v.dias) / t.ventas.length) },
    ] as Column<Total>[];
  const [asesor, agencia] = [columnasTotal('Asesor'), columnasTotal('Agencia')];
  const blob = await writeExcelFile([
    { sheet: 'Ventas', data: mapObjectsToDataRows(ventas, columnas), columns: columnas, dateFormat: 'dd/mm/yyyy' },
    { sheet: 'Por asesor', data: mapObjectsToDataRows(totales((v) => v.seller_name), asesor), columns: asesor },
    { sheet: 'Por agencia', data: mapObjectsToDataRows(totales((v) => v.agency_name), agencia), columns: agencia },
  ]).toBlob();
  await guardarArchivo(`ventas-${desde}-a-${hasta}.xlsx`, blob);
}
