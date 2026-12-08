// Genera los íconos PNG de la app a partir de un SVG.
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const trebol = (fondo, tam, margen) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${tam}" height="${tam}">
  <rect width="512" height="512" ${fondo ? 'rx="0"' : 'rx="112"'} fill="#0f5132"/>
  <g transform="translate(256 240) scale(${margen}) translate(-256 -240)">
    <g fill="#7ddc9f">
      <circle cx="200" cy="176" r="72"/>
      <circle cx="312" cy="176" r="72"/>
      <circle cx="200" cy="288" r="72"/>
      <circle cx="312" cy="288" r="72"/>
    </g>
    <path d="M256 320 C264 376 288 416 328 440" stroke="#7ddc9f" stroke-width="32" fill="none" stroke-linecap="round"/>
  </g>
</svg>`;

mkdirSync('public', { recursive: true });
const salidas = [
  ['public/icono-192.png', 192, false, 1],
  ['public/icono-512.png', 512, false, 1],
  ['public/icono-maskable-512.png', 512, true, 0.72],
  ['public/apple-touch-icon.png', 180, true, 0.8],
];
for (const [archivo, tam, completo, escala] of salidas) {
  await sharp(Buffer.from(trebol(completo, tam, escala))).png().toFile(archivo);
  console.log('✓', archivo);
}
