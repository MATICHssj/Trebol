// Servidor de la demostración: la misma API (worker/) con SQLite dentro del navegador.
// Los datos se guardan solo en este navegador (IndexedDB) y se pueden reiniciar.
import type { Database, SqlValue } from 'sql.js';
import initSqlJs from 'sql.js/dist/sql-asm.js';
import m1 from '../../migrations/0001_inicial.sql?raw';
import m2 from '../../migrations/0002_reglas_y_reportes.sql?raw';
import m3 from '../../migrations/0003_ubicaciones_en_mapa.sql?raw';
import m4 from '../../migrations/0004_agencia_responsable.sql?raw';
import m5 from '../../migrations/0005_catalogo_clientes.sql?raw';
import m6 from '../../migrations/0006_puestos_y_personal.sql?raw';
import m7 from '../../migrations/0007_gerentes_por_linea.sql?raw';
import m8 from '../../migrations/0008_conteos_y_visto.sql?raw';
import m9 from '../../migrations/0009_apartados_y_lugares.sql?raw';
import { sentenciasDemo } from '../../shared/demo';
import { hashPassword } from '../../worker/auth';
import app from '../../worker/index';
import { PASSWORD_DEMO, type ServidorDemo } from '../modo';

const VERSION_DATOS = 'trebol-demo-v9';
const MIGRACIONES = [m1, m2, m3, m4, m5, m6, m7, m8, m9];

// ---------------------------------------------------------------------------
// Imitación mínima de Cloudflare D1 sobre sql.js

type Fila = Record<string, unknown>;

class Sentencia {
  constructor(
    private db: () => Database,
    private sql: string,
    private params: unknown[] = [],
  ) {}

  bind(...p: unknown[]) {
    return new Sentencia(this.db, this.sql, p);
  }

  ejecutar(): { results: Fila[]; changes: number } {
    const valores = this.params.map((v): SqlValue => {
      if (v === undefined) throw new Error('D1_TYPE_ERROR: undefined no es un valor válido');
      if (v instanceof ArrayBuffer) return new Uint8Array(v);
      if (typeof v === 'boolean') return v ? 1 : 0;
      return v as SqlValue;
    });
    const st = this.db().prepare(this.sql);
    try {
      st.bind(valores);
      const results: Fila[] = [];
      while (st.step()) results.push(st.getAsObject());
      return { results, changes: this.db().getRowsModified() };
    } finally {
      st.free();
    }
  }

  async first<T = Fila>(col?: string): Promise<T | null> {
    const fila = this.ejecutar().results[0];
    if (!fila) return null;
    return (col ? fila[col] : fila) as T;
  }

  async all<T = Fila>() {
    const { results, changes } = this.ejecutar();
    return { results: results as T[], success: true, meta: { changes } };
  }

  async run() {
    const { changes } = this.ejecutar();
    return { results: [], success: true, meta: { changes } };
  }

  async raw() {
    return this.ejecutar().results.map((f) => Object.values(f));
  }
}

class D1Demo {
  constructor(private db: () => Database) {}
  prepare(sql: string) {
    return new Sentencia(this.db, sql);
  }
  async batch(sentencias: Sentencia[]) {
    const db = this.db();
    db.run('BEGIN');
    try {
      const salida = sentencias.map((s) => {
        const r = s.ejecutar();
        return { results: r.results, success: true, meta: { changes: r.changes } };
      });
      db.run('COMMIT');
      return salida;
    } catch (e) {
      db.run('ROLLBACK');
      throw e;
    }
  }
  async exec(sql: string) {
    this.db().exec(sql);
  }
}

// ---------------------------------------------------------------------------
// Guardado en IndexedDB (si el navegador lo permite)

function abrirIDB(): Promise<IDBDatabase | null> {
  return new Promise((ok) => {
    try {
      const r = indexedDB.open('trebol-demo', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('datos');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
}

async function leerGuardado(): Promise<Uint8Array | null> {
  const idb = await abrirIDB();
  if (!idb) return null;
  return new Promise((ok) => {
    try {
      const r = idb.transaction('datos').objectStore('datos').get(VERSION_DATOS);
      r.onsuccess = () => ok(r.result instanceof Uint8Array ? r.result : null);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
}

async function escribirGuardado(datos: Uint8Array | null) {
  const idb = await abrirIDB();
  if (!idb) return;
  try {
    const st = idb.transaction('datos', 'readwrite').objectStore('datos');
    if (datos) st.put(datos, VERSION_DATOS);
    else st.delete(VERSION_DATOS);
  } catch {
    /* sin guardado: la demo funciona igual mientras la página esté abierta */
  }
}

// ---------------------------------------------------------------------------

export async function iniciarServidorDemo(): Promise<ServidorDemo> {
  const SQL = await initSqlJs();
  let db: Database;
  const d1 = new D1Demo(() => db);
  const fotos = new Map<string, string>();

  async function crearDesdeCero() {
    db = new SQL.Database();
    db.run('PRAGMA foreign_keys = ON');
    for (const m of MIGRACIONES) db.exec(m);
    let hash: string | null = null;
    const sentencias = await sentenciasDemo({
      ahora: Date.now(),
      password: PASSWORD_DEMO,
      hash: async (p) => (hash ??= await hashPassword(p)),
    });
    db.exec(sentencias.join('\n'));
  }

  const guardado = await leerGuardado();
  if (guardado) {
    try {
      db = new SQL.Database(guardado);
      db.run('PRAGMA foreign_keys = ON');
    } catch {
      await crearDesdeCero();
    }
  } else {
    await crearDesdeCero();
  }

  let pendiente: ReturnType<typeof setTimeout> | null = null;
  const guardarYa = () => {
    if (pendiente) clearTimeout(pendiente);
    pendiente = null;
    const datos = db.export();
    db.run('PRAGMA foreign_keys = ON');
    return escribirGuardado(datos);
  };
  const guardar = () => {
    if (pendiente) clearTimeout(pendiente);
    pendiente = setTimeout(guardarYa, 250);
  };
  // Si se cierra la app o se cambia de pantalla con cambios sin guardar, se guardan en ese momento
  const alSalir = () => {
    if (pendiente) guardarYa();
  };
  window.addEventListener('pagehide', alSalir);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && alSalir());

  return {
    async fetch(req: Request) {
      const r = await app.fetch(req, { DB: d1 as unknown as D1Database });
      if (req.method !== 'GET' && r.ok) guardar();
      return r;
    },
    urlFoto(id: string) {
      const hecha = fotos.get(id);
      if (hecha) return hecha;
      const st = db.prepare('SELECT mime, data FROM photos WHERE id = ?');
      try {
        st.bind([id]);
        if (!st.step()) return '';
        const f = st.getAsObject() as { mime: string; data: Uint8Array };
        const url = URL.createObjectURL(new Blob([f.data as BlobPart], { type: f.mime }));
        fotos.set(id, url);
        return url;
      } finally {
        st.free();
      }
    },
    async reiniciar() {
      fotos.forEach((u) => URL.revokeObjectURL(u));
      fotos.clear();
      db.close();
      await crearDesdeCero();
      await escribirGuardado(db.export());
      db.run('PRAGMA foreign_keys = ON');
    },
  };
}
