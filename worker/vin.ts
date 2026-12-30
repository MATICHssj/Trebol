// Lo que se puede saber de un auto por su número de serie, para llenar el alta sola.
import { leerVin, type RespuestaCodigo } from '../shared/vin';
import { limpio } from './rutas/carros';

/**
 * Catálogo público del gobierno de Estados Unidos (NHTSA). Solo se le manda el VIN de un auto que no está en el inventario. Sin
 * respuesta en 4 segundos, se sigue sin él. Solo conoce bien los autos que también se venden allá.
 */
async function deCatalogo(vin: string): Promise<{ brand: string; model: string | null; year: number | null } | null> {
  try {
    const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const f = ((await r.json()) as { Results?: Record<string, string>[] }).Results?.[0];
    // 0 = sin problemas; 1 = el dígito de revisión no cuadra. Con cualquier otro código adivina, y a veces mal.
    if (!f?.Make || !f.ErrorCode?.split(',').every((x) => x.trim() === '0' || x.trim() === '1')) return null;
    const marca = f.Make.length <= 3 ? f.Make : f.Make.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase());
    return { brand: marca.slice(0, 60), model: f.Model?.slice(0, 80) || null, year: Number(f.ModelYear) || null };
  } catch {
    return null;
  }
}

/** Marca y año salen del VIN; el modelo, de otro auto igual que ya pasó por el inventario o del catálogo público. */
export async function datosDeVin(db: D1Database, vin: string): Promise<NonNullable<RespuestaCodigo['datos']>> {
  const propio = leerVin(vin);
  // Los primeros 8 caracteres son iguales en los autos del mismo modelo
  const { results } = await db
    .prepare(`SELECT brand, model, version, transmission FROM cars WHERE vin IS NOT NULL AND substr(${limpio('vin')}, 1, 8) = ? ORDER BY created_at DESC LIMIT 20`)
    .bind(vin.slice(0, 8))
    .all<{ brand: string; model: string; version: string | null; transmission: string | null }>();
  const igual = <K extends 'brand' | 'model' | 'version' | 'transmission'>(k: K) => (results.length && results.every((x) => x[k] === results[0][k]) ? results[0][k] : null);
  if (igual('model')) return { brand: igual('brand'), model: igual('model'), version: igual('version'), transmission: igual('transmission'), year: propio.year, aviso: propio.aviso };
  const cat = await deCatalogo(vin);
  return { brand: propio.brand ?? cat?.brand ?? null, model: cat?.model ?? null, version: null, transmission: null, year: propio.year ?? cat?.year ?? null, aviso: propio.aviso };
}
