// Genera los íconos PNG de la app (trébol de corazones blanco sobre azul).
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const CORAZON = 'M0 0 C -14 -11 -22 -21 -15 -30 C -9 -37 -2 -34 0 -28 C 2 -34 9 -37 15 -30 C 22 -21 14 -11 0 0 Z';
const trebol = (tam, completo, escala) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${tam}" height="${tam}">
  <rect width="100" height="100" ${completo ? '' : 'rx="24"'} fill="#174ea6"/>
  <g transform="translate(50 50) scale(${escala})" fill="#ffffff">
    ${[45, 135, 225, 315].map((a) => `<path d="${CORAZON}" transform="rotate(${a}) translate(0 -3)"/>`).join('')}
  </g>
</svg>`;

mkdirSync('public', { recursive: true });
for (const [archivo, tam, completo, escala] of [
  ['public/icono-192.png', 192, false, 1.02],
  ['public/icono-512.png', 512, false, 1.02],
  ['public/icono-maskable-512.png', 512, true, 0.8],
  ['public/apple-touch-icon.png', 180, true, 0.9],
]) {
  await sharp(Buffer.from(trebol(tam, completo, escala))).png().toFile(archivo);
  console.log('✓', archivo);
}
