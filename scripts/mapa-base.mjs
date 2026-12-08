// Genera src/mapa/base.json: alcaldías y municipios simplificados de la zona de las agencias.
// Lo usa la versión demo, donde no se pueden cargar mapas de internet.
// Fuente: límites municipales CONABIO/INEGI 2023 (github.com/PhantomInsights/mexico-geojson).
// Uso: node scripts/mapa-base.mjs <cdmx.json> <edomex.json>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [cdmx, edomex] = process.argv.slice(2);
if (!cdmx || !edomex) throw new Error('Uso: node scripts/mapa-base.mjs <cdmx.json> <edomex.json>');

// Zona: de Álvaro Obregón a Texcoco, y de Gustavo A. Madero a Chalco.
const ZONA = { oeste: -99.32, este: -98.76, sur: 19.2, norte: 19.62 };
const TOLERANCIA = 0.0012; // grados (~130 m)

function dentro([lng, lat]) {
  return lng >= ZONA.oeste && lng <= ZONA.este && lat >= ZONA.sur && lat <= ZONA.norte;
}

// Douglas-Peucker
function simplificar(puntos, tol) {
  if (puntos.length < 3) return puntos;
  const d2 = (p, a, b) => {
    const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
    const dx = x2 - x1, dy = y2 - y1;
    const t = dx || dy ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))) : 0;
    const px = x1 + t * dx - x, py = y1 + t * dy - y;
    return px * px + py * py;
  };
  const marcar = new Uint8Array(puntos.length);
  marcar[0] = marcar[puntos.length - 1] = 1;
  const pila = [[0, puntos.length - 1]];
  while (pila.length) {
    const [i, j] = pila.pop();
    let max = 0, k = -1;
    for (let m = i + 1; m < j; m++) {
      const d = d2(puntos[m], puntos[i], puntos[j]);
      if (d > max) (max = d), (k = m);
    }
    if (k >= 0 && max > tol * tol) {
      marcar[k] = 1;
      pila.push([i, k], [k, j]);
    }
  }
  return puntos.filter((_, i) => marcar[i]);
}

const r = (n) => Math.round(n * 10000) / 10000;

function area(anillo) {
  let s = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) s += (anillo[j][0] + anillo[i][0]) * (anillo[j][1] - anillo[i][1]);
  return Math.abs(s / 2);
}

function centro(anillo) {
  // Centroide del polígono (suficiente para poner la etiqueta)
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const f = anillo[j][0] * anillo[i][1] - anillo[i][0] * anillo[j][1];
    a += f;
    cx += (anillo[j][0] + anillo[i][0]) * f;
    cy += (anillo[j][1] + anillo[i][1]) * f;
  }
  return [r(cx / (3 * a)), r(cy / (3 * a))];
}

const salida = [];
for (const [archivo, entidad] of [[cdmx, 'cdmx'], [edomex, 'mex']]) {
  const datos = JSON.parse(readFileSync(archivo, 'utf8'));
  for (const f of datos.features) {
    const g = f.geometry;
    const poligonos = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const exteriores = poligonos.map((p) => p[0]);
    if (!exteriores.some((anillo) => anillo.some(dentro))) continue;
    const anillos = exteriores
      .map((anillo) => simplificar(anillo, TOLERANCIA).map(([x, y]) => [r(x), r(y)]))
      .filter((anillo) => anillo.length >= 4 && area(anillo) > 0.00002);
    if (!anillos.length) continue;
    const mayor = anillos.reduce((a, b) => (area(a) > area(b) ? a : b));
    salida.push({ n: f.properties.NOMGEO, e: entidad, c: centro(mayor), p: anillos });
  }
}

mkdirSync('src/mapa', { recursive: true });
const json = JSON.stringify({ fuente: 'CONABIO/INEGI 2023, simplificado', zona: ZONA, municipios: salida });
writeFileSync('src/mapa/base.json', json);
console.log(`✓ src/mapa/base.json: ${salida.length} municipios, ${(json.length / 1024).toFixed(0)} KB`);
