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
import m10 from '../../migrations/0010_marca_de_agencia.sql?raw';
import m11 from '../../migrations/0011_fotos_en_r2.sql?raw';
import m12 from '../../migrations/0012_operacion.sql?raw';
import m13 from '../../migrations/0013_control.sql?raw';
import m14 from '../../migrations/0014_clientes_y_cuidado.sql?raw';
import m15 from '../../migrations/0015_panel_y_firma.sql?raw';
import m16 from '../../migrations/0016_placas_y_citas_del_qr.sql?raw';
import m17 from '../../migrations/0017_puestos_y_comisiones.sql?raw';
import m18 from '../../migrations/0018_datos_y_seguridad.sql?raw';
import { sentenciasDemo } from './datos';
import { hashPassword } from '../../worker/auth';
import { recordatorios } from '../../worker/avisos';
import { mantenimiento } from '../../worker/borrado';
import { codigoDe, pasoDe } from '../../worker/totp';
import app from '../../worker/index';
import { PASSWORD_DEMO, type ServidorDemo } from '../modo';
import { CLAVE } from '../grupo';

// Sube con cada migración nueva: los datos guardados de una versión anterior no tienen las columnas nuevas.
const VERSION_DATOS = `${CLAVE}-demo-v20`;
const MIGRACIONES = [m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, m17, m18];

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

// La conexión se abre una vez y se queda abierta: así, al cerrar la app, el guardado empieza en ese mismo
// instante (sin esperar a abrir la base), y el navegador lo termina aunque la página ya se esté yendo.
let idbAbierta: IDBDatabase | null = null;
let abriendo: Promise<IDBDatabase | null> | null = null;

function abrirIDB(): Promise<IDBDatabase | null> {
  abriendo ??= new Promise((ok) => {
    try {
      const r = indexedDB.open(`${CLAVE}-demo`, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('datos');
      r.onsuccess = () => {
        const idb = r.result;
        idbAbierta = idb;
        idb.onclose = () => {
          idbAbierta = null;
          abriendo = null;
        };
        ok(idb);
      };
      r.onerror = () => {
        abriendo = null;
        ok(null);
      };
    } catch {
      abriendo = null;
      ok(null);
    }
  });
  return abriendo;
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

function escribirEn(idb: IDBDatabase, datos: Uint8Array | null): boolean {
  try {
    const tx = idb.transaction('datos', 'readwrite');
    const st = tx.objectStore('datos');
    if (datos) st.put(datos, VERSION_DATOS);
    else st.delete(VERSION_DATOS);
    // Que se escriba ya, sin esperar a que termine lo que está haciendo la página
    tx.commit?.();
    return true;
  } catch {
    return false;
  }
}

async function escribirGuardado(datos: Uint8Array | null) {
  // Con la conexión ya abierta se escribe sin esperar (importa al cerrar la app)
  if (idbAbierta && escribirEn(idbAbierta, datos)) return;
  idbAbierta = null;
  abriendo = null;
  const idb = await abrirIDB();
  if (idb) escribirEn(idb, datos);
  /* sin guardado: la demo funciona igual mientras la página esté abierta */
}

// ---------------------------------------------------------------------------

export async function iniciarServidorDemo(): Promise<ServidorDemo> {
  const SQL = await initSqlJs();
  let db: Database;
  const d1 = new D1Demo(() => db);
  const fotos = new Map<string, string>();

  // En la app real esto corre solo cada 15 minutos en el servidor
  const env = { DB: d1 as unknown as D1Database };
  const recordar = () =>
    recordatorios(env, { siempre: true })
      .then(() => mantenimiento(env, { ejemplo: true }))
      .catch((e) => console.error(e));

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
    // Administración entra con dos pasos, para enseñarlo
    db.run("UPDATE users SET totp_secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' WHERE email = 'admin@demo.mx'");
    await recordar();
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
  // Cada cambio se guarda enseguida (una tanda de cambios seguidos, una sola vez), para no perderlo si
  // la persona cierra la app justo después de guardar.
  const guardar = () => {
    if (pendiente) clearTimeout(pendiente);
    pendiente = setTimeout(guardarYa, 0);
  };
  // Si se cierra la app o se cambia de pantalla con cambios sin guardar, se guardan en ese momento
  const alSalir = () => {
    if (pendiente) guardarYa();
  };
  window.addEventListener('pagehide', alSalir);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && alSalir());

  if (guardado) await recordar();
  window.setInterval(recordar, 60_000);

  return {
    async fetch(req: Request) {
      const r = await app.fetch(req, { DB: d1 as unknown as D1Database });
      if (req.method !== 'GET' && r.ok) guardar();
      return r;
    },
    // En la app real el código sale en el celular de cada persona; aquí se enseña en la pantalla
    async codigo(email?: string) {
      const st = db.prepare('SELECT COALESCE(totp_secret, totp_new) AS s FROM users WHERE email = ?');
      try {
        st.bind([email ?? '']);
        const s = st.step() ? (st.getAsObject().s as string | null) : null;
        if (!s) return null;
        // Para poder cambiar de persona muchas veces seguidas
        db.run('UPDATE users SET totp_step = 0 WHERE email = ?', [email ?? '']);
        return await codigoDe(s, pasoDe(Date.now()));
      } finally {
        st.free();
      }
    },
    urlFoto(id: string) {
      const hecha = fotos.get(id);
      if (hecha) return hecha;
      const st = db.prepare('SELECT mime, data FROM photos WHERE id = ?1 UNION ALL SELECT mime, data FROM appraisal_photos WHERE id = ?1 UNION ALL SELECT mime, data FROM damage_photos WHERE id = ?1 UNION ALL SELECT mime, data FROM plate_photos WHERE id = ?1');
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
