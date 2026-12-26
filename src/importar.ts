// Lee la lista de autos de una agencia (.xlsx o .csv) y acomoda sus columnas. Se carga solo al abrir «Cargar desde Excel».
import readExcelFile from 'read-excel-file/browser';
import writeExcelFile from 'write-excel-file/browser';
import { normalizar } from '../shared/texto';
import { guardarArchivo } from './descargar';

export interface FilaExcel {
  n: number;
  brand?: string;
  model?: string;
  version?: string;
  year?: string;
  color?: string;
  mileage?: string;
  transmission?: string;
  plates?: string;
  vin?: string;
  stock_number?: string;
  price?: string;
  condition?: string;
  status?: string;
  notes?: string;
  cost?: string;
  spot?: string;
  agencia?: string;
}
type Campo = Exclude<keyof FilaExcel, 'n'>;

/** Nombre de cada columna en la plantilla y otras formas en que la gente la escribe. */
export const COLUMNAS: { campo: Campo; nombre: string; otros: string[] }[] = [
  { campo: 'brand', nombre: 'Marca', otros: ['fabricante', 'armadora'] },
  { campo: 'model', nombre: 'Modelo', otros: ['submarca', 'linea', 'nombre', 'vehiculo', 'auto', 'unidad'] },
  { campo: 'version', nombre: 'Versión', otros: ['trim', 'equipamiento'] },
  { campo: 'year', nombre: 'Año', otros: ['ano modelo', 'año modelo', 'modelo año', 'anio', 'ano'] },
  { campo: 'color', nombre: 'Color', otros: ['color exterior'] },
  { campo: 'condition', nombre: 'Tipo', otros: ['condicion', 'nuevo o seminuevo', 'nuevo/seminuevo'] },
  { campo: 'mileage', nombre: 'Kilometraje', otros: ['km', 'kms', 'kilometros', 'odometro'] },
  { campo: 'transmission', nombre: 'Transmisión', otros: ['trans'] },
  { campo: 'price', nombre: 'Precio', otros: ['precio de venta', 'precio venta', 'precio publico', 'precio lista', 'precio de lista'] },
  { campo: 'cost', nombre: 'Costo', otros: ['costo de compra', 'costo compra', 'precio de compra', 'precio compra', 'toma'] },
  { campo: 'stock_number', nombre: 'No. inventario', otros: ['inventario', 'no inventario', 'numero de inventario', 'num inventario', 'stock', 'no. stock', 'folio', 'clave', 'economico', 'no. economico'] },
  { campo: 'plates', nombre: 'Placas', otros: ['placa', 'matricula'] },
  { campo: 'vin', nombre: 'VIN', otros: ['serie', 'no. serie', 'no. de serie', 'no de serie', 'numero de serie', 'niv', 'numero de serie (vin)', 'chasis'] },
  { campo: 'agencia', nombre: 'Agencia', otros: ['sucursal', 'ubicacion', 'es de', 'lugar'] },
  { campo: 'spot', nombre: 'Lugar en el patio', otros: ['cajon', 'fila', 'lugar patio'] },
  { campo: 'status', nombre: 'Estado', otros: ['estatus', 'status', 'situacion'] },
  { campo: 'notes', nombre: 'Notas', otros: ['observaciones', 'comentarios', 'nota'] },
];
const limpio = (s: unknown) => normalizar(String(s ?? '')).replace(/[*:]/g, '').replace(/\s+/g, ' ').trim();
const CAMPO_DE = new Map<string, Campo>(COLUMNAS.flatMap((c) => [c.nombre, ...c.otros].map((n) => [limpio(n), c.campo] as const)));

/** CSV con comas, punto y coma o tabuladores, con comillas. */
function leerCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, '');
  // El separador se busca en varios renglones: el primero puede ser solo un título
  const muestra = t.split('\n', 15);
  const cuantos = (x: string) => Math.max(...muestra.map((r) => r.split(x).length));
  const sep = [',', ';', '\t'].sort((a, b) => cuantos(b) - cuantos(a))[0];
  const filas: string[][] = [[]];
  let campo = '';
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (dentro) {
      if (x === '"' && t[i + 1] === '"') (campo += '"'), i++;
      else if (x === '"') dentro = false;
      else campo += x;
    } else if (x === '"') dentro = true;
    else if (x === sep || x === '\n') {
      filas[filas.length - 1].push(campo.replace(/\r$/, ''));
      campo = '';
      if (x === '\n') filas.push([]);
    } else campo += x;
  }
  filas[filas.length - 1].push(campo);
  return filas;
}

async function leerCeldas(archivo: File): Promise<unknown[][]> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.xls')) throw new Error('Ese archivo es de un Excel antiguo (.xls). Ábrelo y guárdalo como «Libro de Excel (.xlsx)».');
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt')) {
    const bytes = await archivo.arrayBuffer();
    // Excel en español suele guardar los CSV en Windows-1252, no en UTF-8
    try {
      return leerCsv(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      return leerCsv(new TextDecoder('windows-1252').decode(bytes));
    }
  }
  try {
    const hojas = await readExcelFile(archivo);
    // La primera hoja que tenga algo
    return (hojas.find((h) => h.data.length > 1) ?? hojas[0])?.data ?? [];
  } catch {
    throw new Error('No se pudo leer el archivo. Debe ser de Excel (.xlsx) o .csv.');
  }
}

export interface Lectura {
  filas: FilaExcel[];
  /** Columnas que se entendieron y las que no */
  usadas: string[];
  ignoradas: string[];
}

export async function leerArchivo(archivo: File): Promise<Lectura> {
  const celdas = await leerCeldas(archivo);
  // Los títulos pueden no estar en la primera fila (logotipo, nombre de la agencia, fecha…)
  const i = celdas.slice(0, 15).findIndex((f) => {
    const campos = f.map((x) => CAMPO_DE.get(limpio(x)));
    return campos.includes('brand') && campos.includes('model');
  });
  if (i < 0) throw new Error('No encontré las columnas «Marca» y «Modelo». Revisa que la primera fila tenga los títulos, o usa la plantilla.');
  const titulos = celdas[i];
  const campos = titulos.map((x) => CAMPO_DE.get(limpio(x)));
  // Si dos columnas dicen lo mismo, cuenta la primera
  const primero = campos.map((c, k) => (c && campos.indexOf(c) === k ? c : undefined));
  const filas: FilaExcel[] = [];
  celdas.slice(i + 1).forEach((f, k) => {
    const fila: FilaExcel = { n: i + k + 2 };
    primero.forEach((c, col) => {
      const v = f[col];
      if (!c || v === null || v === undefined || String(v).trim() === '') return;
      fila[c] = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim();
    });
    if (Object.keys(fila).length === 1) return;
    if (fila.condition) {
      const t = normalizar(fila.condition);
      fila.condition = t.startsWith('semi') || t.startsWith('usad') ? 'seminuevo' : t.startsWith('nuev') ? 'nuevo' : fila.condition;
    }
    // «45,300 km» y «$ 289,900.00» se leen como números
    for (const c of ['mileage', 'price', 'cost', 'year'] as const) if (fila[c]) fila[c] = fila[c]!.replace(/\s*(kms?\.?|mxn|pesos|m\.?n\.?)\s*$/i, '').trim();
    filas.push(fila);
  });
  if (!filas.length) throw new Error('El archivo tiene los títulos, pero ningún auto abajo.');
  return {
    filas,
    usadas: primero.flatMap((c) => (c ? [COLUMNAS.find((x) => x.campo === c)!.nombre] : [])),
    ignoradas: titulos.flatMap((t, k) => (String(t ?? '').trim() && !primero[k] ? [String(t).trim()] : [])),
  };
}

/** Plantilla con los títulos y un renglón de ejemplo. */
export async function descargarPlantilla(conCosto: boolean, agencia: string) {
  const ejemplo: Partial<Record<Campo, string | number>> = {
    brand: 'Toyota', model: 'Corolla', version: 'LE', year: 2021, color: 'Blanco', condition: 'Seminuevo', mileage: 45300, transmission: 'Automática', price: 289900, cost: 245000,
    stock_number: 'INV-0001', plates: 'ABC-12-34', vin: '', agencia, spot: 'Fila A, cajón 3', status: 'Disponible', notes: 'Borra este renglón de ejemplo',
  };
  const cols = COLUMNAS.filter((c) => conCosto || c.campo !== 'cost');
  const blob = await writeExcelFile(
    [
      cols.map((c) => ({ value: c.nombre, fontWeight: 'bold' as const, backgroundColor: '#E2E8F0' })),
      cols.map((c) => ({ value: ejemplo[c.campo] ?? '' })),
    ],
    { columns: cols.map((c) => ({ width: Math.max(12, c.nombre.length + 3) })), sheet: 'Autos' },
  ).toBlob();
  await guardarArchivo('plantilla-autos.xlsx', blob);
}
