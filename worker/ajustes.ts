// Ajustes de la copia guardados en la tabla settings (JSON por clave).
import type { Cliente } from '../shared/cliente';
import { esModulo } from '../shared/control';
import { ahora } from './util';

declare const __CLIENTE__: Cliente;

export async function leerAjuste<T extends object>(db: D1Database, clave: string, inicial: T): Promise<T> {
  const f = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(clave).first<{ value: string }>();
  try {
    return f ? { ...inicial, ...(JSON.parse(f.value) as Partial<T>) } : inicial;
  } catch {
    return inicial;
  }
}

export const guardarAjuste = (db: D1Database, clave: string, valor: object, quien: string | null) =>
  db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)').bind(clave, JSON.stringify(valor), quien, ahora());

/** Módulos apagados: los que eligió Dirección o, mientras no elija, los de clientes/<id>.json. */
export async function modulosApagados(db: D1Database): Promise<string[]> {
  const deFabrica = typeof __CLIENTE__ === 'undefined' ? [] : (__CLIENTE__.ocultos ?? []);
  const { ocultos } = await leerAjuste<{ ocultos: string[] }>(db, 'modulos', { ocultos: deFabrica });
  return Array.isArray(ocultos) ? ocultos.filter(esModulo) : [];
}
