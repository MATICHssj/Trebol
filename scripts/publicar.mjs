// Lleva la misma versión a las copias de todos los clientes.
//   npm run publicar                 ensayo: compila la copia de cada cliente y no publica nada
//   npm run publicar -- <id> <id>    lo mismo, solo con esos clientes
//   npm run publicar -- --si         respalda la base, la actualiza y publica, cliente por cliente
// Lee copias.json (ver copias.ejemplo.json; no se sube a git). Si algo falla, se detiene ahí y dice quién quedó pendiente.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const deVerdad = args.includes('--si');
const ARCHIVO = process.env.COPIAS ?? 'copias.json';
if (!fs.existsSync(ARCHIVO)) {
  console.error(`Falta ${ARCHIVO}. Cópialo de copias.ejemplo.json y pon ahí la copia de cada cliente.`);
  process.exit(1);
}
const copias = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
const pedidos = args.filter((a) => !a.startsWith('--'));
const ids = pedidos.length ? pedidos : Object.keys(copias);
const mal = args.find((a) => a.startsWith('--') && a !== '--si');
if (mal) terminar(`No conozco la opción ${mal}.`);
const vistos = { nombre: new Map(), database_id: new Map() };
for (const [id, c] of Object.entries(copias)) {
  for (const k of ['nombre', 'base', 'database_id']) if (!c[k]) terminar(`A «${id}» le falta «${k}» en ${ARCHIVO}.`);
  // Dos clientes con la misma base verían los datos uno del otro
  for (const k of ['nombre', 'database_id']) {
    if (vistos[k].has(c[k])) terminar(`«${id}» y «${vistos[k].get(c[k])}» tienen el mismo «${k}». Cada cliente necesita el suyo.`);
    vistos[k].set(c[k], id);
  }
}
for (const id of ids) {
  if (!copias[id]) terminar(`«${id}» no está en ${ARCHIVO}.`);
  if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(`clientes/${id}.json`)) terminar(`Falta clientes/${id}.json.`);
  if (deVerdad && /^[0-]+$/.test(copias[id].database_id)) terminar(`Pon el database_id real de «${id}».`);
}

function terminar(m) {
  console.error(m);
  process.exit(1);
}
function correr(cmd, a, env = {}) {
  const r = spawnSync('npx', [cmd, ...a], { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${a[0]} no terminó bien`);
}

/** wrangler.jsonc tal cual, con el nombre, la base y lo propio de esta copia. */
function configurar(id) {
  const c = copias[id];
  const base = JSON.parse(fs.readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  const config = {
    ...base, ...(c.wrangler ?? {}), name: c.nombre,
    d1_databases: [{ ...base.d1_databases[0], database_name: c.base, database_id: c.database_id }],
  };
  const archivo = `wrangler.copia-${id}.json`;
  fs.writeFileSync(archivo, JSON.stringify(config, null, 2));
  return archivo;
}

console.log(`${deVerdad ? 'Publicar' : 'Ensayo, sin publicar'}: ${ids.join(', ')}`);
correr('tsc', ['--noEmit', '-p', 'tsconfig.app.json']);
correr('tsc', ['--noEmit', '-p', 'tsconfig.worker.json']);
const hechos = [];
for (const id of ids) {
  console.log(`\n=== ${id} (${copias[id].nombre}) ===`);
  const archivo = configurar(id);
  try {
    correr('vite', ['build'], { CLIENTE: id, WRANGLER_CONFIG: archivo });
    if (deVerdad) {
      fs.mkdirSync('respaldos', { recursive: true });
      const respaldo = path.join('respaldos', `${id}-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);
      correr('wrangler', ['d1', 'export', 'DB', '--remote', '--output', respaldo, '--config', archivo]);
      correr('wrangler', ['d1', 'migrations', 'apply', 'DB', '--remote', '--config', archivo]);
      correr('wrangler', ['deploy']);
    } else {
      correr('wrangler', ['deploy', '--dry-run']);
    }
    hechos.push(id);
  } catch (e) {
    const faltan = ids.filter((x) => !hechos.includes(x));
    console.error(`\nSe detuvo en «${id}»: ${e.message}.\nListos: ${hechos.join(', ') || 'ninguno'}. Pendientes: ${faltan.join(', ')}.`);
    process.exitCode = 1;
    break;
  } finally {
    fs.rmSync(archivo, { force: true });
  }
}
if (!process.exitCode) console.log(`\n${deVerdad ? 'Publicadas' : 'Compilan bien'}: ${hechos.join(', ')}.${deVerdad ? '' : ' Para publicarlas: npm run publicar -- --si'}`);
