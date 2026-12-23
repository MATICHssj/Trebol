// A partir de los dos colores de una agencia (principal y acento) se calculan todos los tonos de la app.
// Se calcula en OKLCH (luz, intensidad y tono): así los tonos se ven parejos con cualquier color, y los oscuros
// quedan siempre lo bastante oscuros para que el texto blanco se lea, aunque el color de la agencia sea claro.

const HEX = /^#[0-9a-f]{6}$/i;
export const esColor = (x: unknown): x is string => typeof x === 'string' && HEX.test(x);

type Oklch = { l: number; c: number; h: number };

const aLineal = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const aSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function deHex(hex: string): Oklch {
  const [r, g, b] = [1, 3, 5].map((i) => aLineal(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function aRgb({ l, c, h }: Oklch): number[] {
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

function aHex(x: Oklch): string {
  // Si el tono no existe en pantalla (muy intenso para su luz), se baja la intensidad hasta que quepa
  let c = x.c;
  let rgb = aRgb(x);
  while (c > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) {
    c = Math.max(0, c - 0.004);
    rgb = aRgb({ ...x, c });
  }
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, aSrgb(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** Tono de cada escalón: cuánta luz tiene (respecto del color base) y qué parte de su intensidad conserva. */
function escala(base: string, tope: [number, number], pasos: Record<string, [luz: number, intensidad: number]>): Record<string, string> {
  const o = deHex(base);
  const l = Math.min(tope[1], Math.max(tope[0], o.l));
  const r: Record<string, string> = {};
  for (const [paso, [luz, intensidad]] of Object.entries(pasos)) {
    // luz > 0: hacia el blanco; luz < 0: hacia el negro; 0: el color de la agencia
    const nueva = luz >= 0 ? l + (1 - l) * luz : l * (1 + luz);
    r[paso] = aHex({ l: nueva, c: o.c * intensidad, h: o.h });
  }
  return r;
}

/** Variables CSS con todos los tonos de una agencia (los usan las clases marca-*, oro-* y fondo de src/index.css). */
export function variablesDeColor(color: string, acento: string): Record<string, string> {
  const marca = escala(color, [0.24, 0.5], {
    50: [0.94, 0.09], 100: [0.86, 0.2], 200: [0.71, 0.42], 300: [0.52, 0.72], 500: [0.24, 1.05], 600: [0.12, 1.03],
    700: [0, 1], 800: [-0.13, 0.9], 900: [-0.27, 0.72], 950: [-0.4, 0.58],
  });
  const oro = escala(acento, [0.6, 0.86], { 100: [0.76, 0.3], 300: [0.24, 0.85], 400: [0, 1], 500: [-0.11, 1], 700: [-0.36, 0.75] });
  const v: Record<string, string> = {};
  for (const [k, hex] of Object.entries(marca)) v[`--color-marca-${k}`] = hex;
  for (const [k, hex] of Object.entries(oro)) v[`--color-oro-${k}`] = hex;
  return v;
}

/** Color de la barra del teléfono y del fondo al abrir la app. */
export const colorTema = (color: string, acento: string) => variablesDeColor(color, acento)['--color-marca-800'];
