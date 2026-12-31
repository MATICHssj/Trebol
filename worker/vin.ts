// Lo que se puede saber de un auto por su número de serie, para llenar el alta sola.
import { modelosDe } from '../shared/modelos';
import { leerVin, type RespuestaCodigo } from '../shared/vin';
import { limpio } from './rutas/carros';

const CARROCERIAS: [RegExp, string][] = [
  [/pickup/i, 'Pickup'],
  [/hatchback/i, 'Hatchback'],
  [/sport utility|crossover/i, 'SUV'],
  [/sedan/i, 'Sedán'],
  [/minivan/i, 'Minivan'],
  [/van/i, 'Van'],
  [/coupe/i, 'Coupé'],
  [/convertible/i, 'Convertible'],
  [/wagon/i, 'Vagoneta'],
];
const COMBUSTIBLES: [RegExp, string][] = [
  [/electric/i, 'eléctrico'],
  [/diesel/i, 'diésel'],
];
const traducir = (lista: [RegExp, string][], x: string | undefined) => (x ? (lista.find(([r]) => r.test(x))?.[1] ?? null) : null);

/**
 * Catálogo público del gobierno de Estados Unidos (NHTSA). Solo se le manda el VIN de un auto que no está en el inventario. Sin
 * respuesta en 4 segundos, se sigue sin él. Conoce los autos que también se venden allá y varios hechos en México.
 */
async function deCatalogo(vin: string) {
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const f = ((await r.json()) as { Results?: Record<string, string>[] }).Results?.[0];
    // 0 = sin problemas; 1 = el dígito de revisión no cuadra; 14 = no conoce algún detalle. Con cualquier otro código adivina, y a veces mal.
    if (!f?.Make || !f.ErrorCode?.split(',').every((x) => ['0', '1', '14'].includes(x.trim()))) return null;
    const marca = f.Make.length <= 3 ? f.Make : f.Make.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase());
    const litros = Number(f.DisplacementL);
    const energia = traducir(COMBUSTIBLES, f.FuelTypePrimary);
    return {
      brand: marca.slice(0, 60),
      model: f.Model?.slice(0, 80) || null,
      // «L/LE/SE» es la lista de versiones posibles, no la de este auto
      version: f.Trim && !/[/,(]/.test(f.Trim) ? f.Trim.slice(0, 80) : null,
      transmission: /cvt|continuously/i.test(f.TransmissionStyle ?? '') ? 'CVT' : /^automatic/i.test(f.TransmissionStyle ?? '') ? 'Automática' : /^manual/i.test(f.TransmissionStyle ?? '') ? 'Manual' : null,
      year: Number(f.ModelYear) || null,
      motor: [litros ? `${litros.toFixed(1)} L` : null, litros && f.EngineCylinders ? `${f.EngineCylinders} cilindros` : null, energia].filter(Boolean).join(', ') || null,
      carroceria: traducir(CARROCERIAS, f.BodyClass),
    };
  } catch {
    return null;
  }
}

type Igual = { brand: string; model: string; version: string | null; transmission: string | null };

/**
 * Marca y año salen del VIN. El modelo, de otro auto igual que ya pasó por el inventario o del catálogo público. Si nadie lo
 * conoce, se proponen los modelos de la marca: al guardar el auto, los siguientes iguales ya se reconocen solos.
 */
export async function datosDeVin(db: D1Database, vin: string): Promise<NonNullable<RespuestaCodigo['datos']>> {
  const propio = leerVin(vin);
  // Los primeros 8 caracteres son iguales en los autos del mismo modelo
  const { results } = await db
    .prepare(`SELECT brand, model, version, transmission FROM cars WHERE vin IS NOT NULL AND substr(${limpio('vin')}, 1, 8) = ? ORDER BY created_at DESC LIMIT 20`)
    .bind(vin.slice(0, 8))
    .all<Igual>();
  const igual = <K extends keyof Igual>(k: K) => (results.length && results.every((x) => x[k] === results[0][k]) ? results[0][k] : null);
  const cat = await deCatalogo(vin);
  const comun = { year: propio.year ?? cat?.year ?? null, aviso: propio.aviso, motor: cat?.motor ?? null, carroceria: cat?.carroceria ?? null };
  if (igual('model')) return { ...comun, brand: igual('brand'), model: igual('model'), version: igual('version'), transmission: igual('transmission') ?? cat?.transmission ?? null, fuente: 'inventario', opciones: [] };
  const brand = propio.brand ?? cat?.brand ?? null;
  if (cat?.model) return { ...comun, brand, model: cat.model, version: cat.version, transmission: cat.transmission, fuente: 'catalogo', opciones: [] };
  // Primero los que comparten número con autos ya registrados; luego los más vistos de la marca
  const { results: vistos } = brand
    ? await db
        .prepare(`SELECT model FROM cars WHERE lower(brand) = lower(?) GROUP BY model ORDER BY MAX(vin IS NOT NULL AND substr(${limpio('vin')}, 1, 8) = ?) DESC, MAX(vin IS NOT NULL AND substr(${limpio('vin')}, 1, 6) = ?) DESC, COUNT(*) DESC LIMIT 12`)
        .bind(brand, vin.slice(0, 8), vin.slice(0, 6))
        .all<{ model: string }>()
    : { results: [] };
  const opciones = [...new Map([...vistos.map((x) => x.model), ...modelosDe(brand)].map((m) => [m.toLowerCase(), m])).values()].slice(0, 24);
  return { ...comun, brand, model: null, version: null, transmission: cat?.transmission ?? null, fuente: null, opciones };
}
