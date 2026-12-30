// Alta de muchos autos a la vez desde una hoja de Excel. El archivo se lee en el teléfono o la computadora; aquí llegan las filas,
// se revisan todas y se guardan juntas.
import { avisarBuscados } from './prospectos';
import type { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { motivoNoLinea, motivoNoMarca } from '../../shared/reglas';
import { normalizar } from '../../shared/texto';
import { exigir } from '../auth';
import type { App } from '../tipos';
import { ahora, entero, error, nuevoId, texto } from '../util';
import { clavePlacas } from '../../shared/vin';
import { camposCarro, limpio, textoBusqueda } from './carros';

const MAX_FILAS = 300;

export interface FilaRevisada {
  n: number;
  label: string;
  errores: string[];
  /** Ya está en el inventario (o repetida en el mismo archivo): se salta */
  repetido: string | null;
  agencia: string | null;
}

export function montarImportar(carros: Hono<App>) {
  carros.post('/importar', async (c) => {
    exigir(c, 'carros.agregar');
    const db = c.env.DB;
    const u = c.var.user;
    const b = await c.req.json<{ agency_id?: unknown; filas?: unknown; revisar?: unknown }>();
    const filas = Array.isArray(b.filas) ? (b.filas as Record<string, unknown>[]) : [];
    if (!filas.length) error(400, 'El archivo no trae autos');
    if (filas.length > MAX_FILAS) error(400, `Son ${filas.length} autos. Sube máximo ${MAX_FILAS} a la vez: parte el archivo en dos.`);
    const { results: lugares } = await db
      .prepare("SELECT id, name, brand FROM agencies WHERE active = 1 AND kind IN ('agencia', 'bodega')")
      .all<{ id: string; name: string; brand: string | null }>();
    const porOmision = lugares.find((a) => a.id === b.agency_id);
    if (!porOmision) error(400, 'Elige a qué agencia entran los autos');
    const veCostos = u.permissions.includes('costos.ver');

    // Lo que ya está en el inventario con esos VIN, placas o números
    const claves = (k: string) => JSON.stringify(filas.map((f) => clavePlacas(String(f?.[k] ?? ''))).filter(Boolean));
    const { results: hay } = await db
      .prepare(
        `SELECT ${limpio('vin')} AS vin, ${limpio('plates')} AS plates, ${limpio('stock_number')} AS stock, brand, model, year FROM cars
          WHERE deleted_at IS NULL AND delivered_at IS NULL
            AND (${limpio('vin')} IN (SELECT value FROM json_each(?)) OR ${limpio('plates')} IN (SELECT value FROM json_each(?)) OR ${limpio('stock_number')} IN (SELECT value FROM json_each(?)))`,
      )
      .bind(claves('vin'), claves('plates'), claves('stock_number'))
      .all<{ vin: string | null; plates: string | null; stock: string | null; brand: string; model: string; year: number | null }>();
    const vistos = new Map<string, string>();
    for (const h of hay) {
      const quien = `${h.brand} ${h.model} ${h.year ?? ''}`.trim();
      if (h.vin) vistos.set(`vin ${h.vin}`, `ya está en el inventario: ${quien}`);
      if (h.plates) vistos.set(`placas ${h.plates}`, `ya está en el inventario: ${quien}`);
      if (h.stock) vistos.set(`número ${h.stock}`, `ya está en el inventario: ${quien}`);
    }

    const buenas: Record<string, unknown>[] = [];
    const t = ahora();
    const revision: FilaRevisada[] = filas.map((f, i) => {
      const n = Number(f?.n) || i + 2;
      const r: FilaRevisada = { n, label: [f?.brand, f?.model, f?.year].filter(Boolean).join(' ') || `Fila ${n}`, errores: [], repetido: null, agencia: porOmision.name };
      const nombre = String(f?.agencia ?? '').trim();
      const ag = nombre ? lugares.find((a) => normalizar(a.name) === normalizar(nombre)) : porOmision;
      if (!ag) r.errores.push(`No existe la agencia «${nombre}».`);
      else r.agencia = ag.name;
      try {
        // Lo apartado o vendido se registra después en su ficha, con el cliente y el asesor
        const estado = normalizar(String(f?.status ?? '')).includes('taller') ? 'taller' : 'disponible';
        const d = camposCarro({ ...f, status: estado });
        const costo = entero(f?.cost, 'El costo', 0, 100_000_000);
        const linea = motivoNoLinea(u, d.condition, 'dar de alta');
        if (linea) r.errores.push(linea);
        const marca = ag ? motivoNoMarca(d, ag) : null;
        if (marca) r.errores.push(`Un ${d.brand} nuevo no puede ser de ${ag!.name}, que vende ${ag!.brand}.`);
        for (const [k, v] of [['vin', d.vin], ['placas', clavePlacas(d.plates)], ['número', clavePlacas(d.stock_number)]] as const) {
          if (!v) continue;
          const clave = `${k} ${v}`;
          if (vistos.has(clave)) r.repetido ??= `Con ${k === 'vin' ? 'el mismo VIN' : k === 'placas' ? 'las mismas placas' : 'el mismo número de inventario'} ${vistos.get(clave)}.`;
          else vistos.set(clave, `viene repetido en este archivo (fila ${n})`);
        }
        if (!r.errores.length && !r.repetido) {
          buenas.push({ ...d, id: nuevoId(), ev: nuevoId(), agency: ag!.id, search: textoBusqueda(d), cost: veCostos ? costo : null, spot: texto(f?.spot, 40), donde: ag!.name });
        }
      } catch (e) {
        if (!(e instanceof HTTPException)) throw e;
        r.errores.push(`${e.message}.`.replace('..', '.'));
      }
      return r;
    });
    if (b.revisar === true) return c.json({ filas: revision, listas: buenas.length });
    if (!buenas.length) error(400, 'No hay autos listos para subir.');

    const j = (k: string) => `json_extract(value, '$.${k}')`;
    const datos = JSON.stringify(buenas);
    await db.batch([
      db
        .prepare(
          `INSERT INTO cars (id, stock_number, vin, plates, brand, model, version, year, color, mileage, transmission, price, status, condition, notes,
                             agency_id, home_agency_id, spot, cost, search_text, created_by, created_at, updated_at)
           SELECT ${['id', 'stock_number', 'vin', 'plates', 'brand', 'model', 'version', 'year', 'color', 'mileage', 'transmission', 'price', 'status', 'condition', 'notes', 'agency', 'agency', 'spot', 'cost', 'search'].map(j).join(', ')}, ?, ?, ?
             FROM json_each(?)`,
        )
        .bind(u.id, t, t, datos),
      db
        .prepare(`INSERT INTO car_events (id, car_id, user_id, type, message, created_at) SELECT ${j('ev')}, ${j('id')}, ?, 'creado', 'Dio de alta el carro en ' || ${j('donde')} || ' desde un archivo de Excel.', ? FROM json_each(?)`)
        .bind(u.id, t, datos),
    ]);
    await avisarBuscados(c, buenas.map((x) => x.id as string));
    return c.json({ ok: true, ids: buenas.map((x) => x.id), filas: revision }, 201);
  });
}
