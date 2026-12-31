// Dónde queda cada foto: en R2 (si la copia lo tiene) o dentro de la base.
import type { Env } from './tipos';

export const claveR2 = (id: string) => `fotos/${id}`;
export const claveMini = (id: string) => `mini/${id}`;

export async function borrarArchivos(env: Env, ids: string[], o: { mini: boolean } = { mini: true }) {
  if (!env.FOTOS || !ids.length) return;
  const claves = ids.flatMap((id) => (o.mini ? [claveR2(id), claveMini(id)] : [claveR2(id)]));
  // R2 borra hasta 1,000 por llamada
  for (let i = 0; i < claves.length; i += 1000) await env.FOTOS.delete(claves.slice(i, i + 1000));
}

const TABLAS = ['photos', 'appraisal_photos', 'damage_photos', 'plate_photos'];
/** Si se activó R2 después, pasa poco a poco las fotos que quedaron dentro de la base. */
export async function pasarAR2(env: Env, cuantas = 12) {
  if (!env.FOTOS) return 0;
  let n = 0;
  for (const t of TABLAS) {
    if (n >= cuantas) break;
    const mini = t === 'photos' ? 'mini, only_mini' : 'NULL AS mini, 0 AS only_mini';
    const { results } = await env.DB.prepare(`SELECT id, mime, data, ${mini} FROM ${t} WHERE r2 = 0 LIMIT ?`).bind(cuantas - n).all<{ id: string; mime: string; data: ArrayBuffer | number[]; mini: ArrayBuffer | number[] | null; only_mini: number }>();
    for (const f of results) {
      const o = { httpMetadata: { contentType: f.mime } };
      const [data, chica] = [new Uint8Array(f.data).buffer, f.mini ? new Uint8Array(f.mini).buffer : null];
      if (f.only_mini) await env.FOTOS.put(claveMini(f.id), data, o);
      else {
        await env.FOTOS.put(claveR2(f.id), data, o);
        if (chica) await env.FOTOS.put(claveMini(f.id), chica, o);
      }
      // Primero el archivo y luego se vacía la base: si algo falla en medio, la foto sigue
      const r = await env.DB.prepare(`UPDATE ${t} SET r2 = 1, data = ?${t === 'photos' ? ', mini = NULL' : ''} WHERE id = ? AND r2 = 0`).bind(new ArrayBuffer(0), f.id).run();
      // Alguien la borró mientras se copiaba
      if (!r.meta.changes) await borrarArchivos(env, [f.id]);
      n++;
    }
  }
  return n;
}
