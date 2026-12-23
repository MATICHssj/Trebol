// Emblemas de la app, como texto SVG centrado en (0,0) dentro de un cuadro de unas 80 unidades y de un solo color.
// Los usan la app (encabezado, mapa, ilustraciones), la build (ícono de la app) y los íconos del APK.

export const EMBLEMAS = [
  { clave: 'iniciales', nombre: 'Iniciales' },
  { clave: 'auto', nombre: 'Auto' },
  { clave: 'estrella', nombre: 'Estrella' },
  { clave: 'escudo', nombre: 'Escudo' },
  { clave: 'trebol', nombre: 'Trébol' },
] as const;
export type Emblema = (typeof EMBLEMAS)[number]['clave'];
export const esEmblema = (x: unknown): x is Emblema => EMBLEMAS.some((e) => e.clave === x);

const CORAZON = 'M0 0 C -14 -11 -22 -21 -15 -30 C -9 -37 -2 -34 0 -28 C 2 -34 9 -37 15 -30 C 22 -21 14 -11 0 0 Z';
const ESTRELLA = 'M0 -34 L8 -8 L34 0 L8 8 L0 34 L-8 8 L-34 0 L-8 -8 Z';
// Auto de frente: carrocería con el parabrisas, los faros y la parrilla recortados
const AUTO =
  'M-15 -25 H15 Q20 -25 21.500 -20 L25.500 -7 Q32 -4 32 3 V15 Q32 18 29 18 H28 V22 Q28 26 24 26 H20 Q16 26 16 22 V18 H-16 V22 Q-16 26 -20 26 H-24 Q-28 26 -28 22 V18 H-29 Q-32 18 -32 15 V3 Q-32 -4 -25.500 -7 L-21.500 -20 Q-20 -25 -15 -25 Z' +
  ' M-13 -18.500 Q-14.500 -18.500 -15 -17 L-18 -7.500 H18 L15 -17 Q14.500 -18.500 13 -18.500 Z' +
  ' M-21 0 A4.500 4.500 0 1 0 -21 9 A4.500 4.500 0 1 0 -21 0 Z M21 0 A4.500 4.500 0 1 0 21 9 A4.500 4.500 0 1 0 21 0 Z' +
  ' M-10 5 H10 V9.500 H-10 Z';
const ESCUDO = 'M0 -34 L27 -25 V-3 Q27 21 0 35 Q-27 21 -27 -3 V-25 Z M0 -25 L19 -18.500 V-3 Q19 15 0 26 Q-19 15 -19 -3 V-18.500 Z M0 -16 L11.500 -12 V-3 Q11.500 9 0 16.500 Q-11.500 9 -11.500 -3 V-12 Z';

const OMITIR = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'grupo', 'agencia', 'agencias', 'autos', 'automotriz', 'sa', 'cv']);

/** Iniciales de una agencia: «Autos Pérez del Norte» → PN; si solo hay una palabra propia, su primera letra. */
export function iniciales(nombre: string): string {
  const todas = nombre.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const propias = todas.filter((p) => !OMITIR.has(p.toLowerCase()));
  const usar = propias.length ? propias : todas;
  return usar.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || 'A';
}

/** Dibujo del emblema, en el color que se pida. `nombre` solo se usa para las iniciales. */
export function emblemaSvg(emblema: Emblema, nombre: string, color: string): string {
  const g = (d: string) => `<g fill="${color}">${d}</g>`;
  switch (emblema) {
    case 'auto':
      return g(`<path fill-rule="evenodd" d="${AUTO}"/>`);
    case 'estrella':
      return g(`<path d="${ESTRELLA}"/><path d="${ESTRELLA}" transform="rotate(45) scale(.6)" opacity=".55"/>`);
    case 'escudo':
      return g(`<path fill-rule="evenodd" d="${ESCUDO}"/>`);
    case 'trebol':
      return g([45, 135, 225, 315].map((a) => `<path d="${CORAZON}" transform="rotate(${a}) translate(0 -3)"/>`).join(''));
    case 'iniciales': {
      const t = iniciales(nombre);
      const tam = t.length > 1 ? 44 : 56;
      return `<text x="0" y="${tam * 0.36}" text-anchor="middle" font-family="Inter, system-ui, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif" font-weight="800" font-size="${tam}" letter-spacing="-1" fill="${color}">${t}</text>`;
    }
  }
}

/** Ícono completo de la app (SVG): el emblema en blanco sobre el color de la agencia. */
export function iconoSvg(o: { emblema: Emblema; nombre: string; fondo: string; tam?: number; completo?: boolean; escala?: number }): string {
  const medida = o.tam ? ` width="${o.tam}" height="${o.tam}"` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${medida}><rect width="100" height="100"${o.completo ? '' : ' rx="24"'} fill="${o.fondo}"/><g transform="translate(50 50) scale(${o.escala ?? 1})">${emblemaSvg(o.emblema, o.nombre, '#ffffff')}</g></svg>`;
}
