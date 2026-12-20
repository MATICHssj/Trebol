// Junta una build de la demo en un solo archivo HTML que se abre con doble clic (sin servidor ni internet).
// Uso:
//   VITE_GRUPO=dalton UN_ARCHIVO=1 npx vite build --mode demo --outDir dist-uno
//   node scripts/un-archivo.mjs dist-uno entregables/grupo-dalton-demo.html
import fs from 'node:fs';
import path from 'node:path';

const [entrada, salida] = process.argv.slice(2);
if (!entrada || !salida) {
  console.error('Uso: node scripts/un-archivo.mjs <carpeta de la build> <archivo .html de salida>');
  process.exit(1);
}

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
