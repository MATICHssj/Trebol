// Arma la demo de un cliente en un solo archivo HTML, que se abre con doble clic (sin servidor ni internet).
// Uso: npm run demo -- <cliente>     → entregables/demo-<cliente>.html   (sin cliente: «tu-agencia»)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const cliente = process.argv[2] ?? process.env.CLIENTE ?? 'tu-agencia';
const entrada = path.join('dist-demo', 'un-archivo');
const salida = path.join('entregables', `demo-${cliente}.html`);
const r = spawnSync('npx', ['vite', 'build', '--mode', 'demo', '--outDir', entrada], {
  stdio: 'inherit',
  env: { ...process.env, CLIENTE: cliente, UN_ARCHIVO: '1' },
});
if (r.status !== 0) process.exit(r.status ?? 1);

let html = fs.readFileSync(path.join(entrada, 'index.html'), 'utf8');
const leer = (ref) => fs.readFileSync(path.join(entrada, ref.replace(/^\.?\//, '')), 'utf8');

// Dentro de <script> el navegador cerraría la etiqueta al ver «</script» o se confundiría con «<!--».
function protegerJs(js) {
  let n = 0;
  const r = js
    .replace(/<\/(script)/gi, (_, s) => {
      n++;
      return `<\\/${s}`;
    })
    .replace(/<!--/g, () => {
      n++;
      return '\\x3C!--';
    });
  return { js: r, n };
}

let scripts = 0;
html = html.replace(/<script type="module"[^>]*\ssrc="([^"]+)"[^>]*><\/script>/g, (_, src) => {
  const { js, n } = protegerJs(leer(src));
  scripts++;
  if (n) console.log(`  ${src}: ${n} secuencias protegidas`);
  return `<script type="module">${js}</script>`;
});
let estilos = 0;
html = html.replace(/<link rel="stylesheet"[^>]*\shref="([^"]+)"[^>]*>/g, (_, href) => {
  estilos++;
  return `<style>${leer(href).replace(/<\/style/gi, '<\\/style')}</style>`;
});
if (scripts !== 1 || estilos !== 1) {
  console.error(`Se esperaba 1 script y 1 hoja de estilos; hubo ${scripts} y ${estilos}. ¿Se usó UN_ARCHIVO=1?`);
  process.exit(1);
}
// Si quedó alguna referencia a un archivo aparte, el HTML no funcionaría solo
const sueltos = html.match(/["'(]\.?\/?assets\/[^"')]+/g);
if (sueltos) {
  console.error('Quedaron archivos sin incluir:', [...new Set(sueltos)].slice(0, 10));
  process.exit(1);
}

fs.mkdirSync(path.dirname(salida), { recursive: true });
fs.writeFileSync(salida, html);
console.log(`Listo: ${salida} (${(fs.statSync(salida).size / 1024 / 1024).toFixed(1)} MB)`);
