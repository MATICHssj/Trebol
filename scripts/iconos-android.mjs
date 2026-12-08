// Íconos y pantalla de inicio del APK (trébol blanco sobre azul), con las medidas de la plantilla de Capacitor.
import sharp from 'sharp';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const RES = 'android/app/src/main/res';
const AZUL = '#174ea6';
const CORAZON = 'M0 0 C -14 -11 -22 -21 -15 -30 C -9 -37 -2 -34 0 -28 C 2 -34 9 -37 15 -30 C 22 -21 14 -11 0 0 Z';
const hojas = (escala) =>
  `<g transform="translate(50 50) scale(${escala})" fill="#ffffff">${[45, 135, 225, 315]
    .map((a) => `<path d="${CORAZON}" transform="rotate(${a}) translate(0 -3)"/>`)
    .join('')}</g>`;
const svg = (w, h, cuerpo) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${w}" height="${h}">${cuerpo}</svg>`);

async function medidas(archivo) {
  const m = await sharp(archivo).metadata();
  return [m.width, m.height];
}

for (const dir of readdirSync(RES)) {
  const ruta = join(RES, dir);
  if (!statSync(ruta).isDirectory()) continue;
  for (const nombre of readdirSync(ruta)) {
    const archivo = join(ruta, nombre);
    if (!nombre.endsWith('.png')) continue;
    const [w, h] = await medidas(archivo);
    let imagen;
    if (nombre === 'ic_launcher.png') imagen = svg(w, h, `<rect width="100" height="100" rx="22" fill="${AZUL}"/>${hojas(1.02)}`);
    else if (nombre === 'ic_launcher_round.png') imagen = svg(w, h, `<circle cx="50" cy="50" r="50" fill="${AZUL}"/>${hojas(0.95)}`);
    else if (nombre === 'ic_launcher_foreground.png') imagen = svg(w, h, hojas(0.72)); // zona segura del ícono adaptable
    else if (nombre === 'splash.png') {
      // Fondo azul con el trébol al centro (sin deformar en pantallas apaisadas)
      const lado = Math.round(Math.min(w, h) * 0.28);
      const trebol = await sharp(svg(lado, lado, hojas(1.05))).png().toBuffer();
      await sharp({ create: { width: w, height: h, channels: 4, background: AZUL } })
        .composite([{ input: trebol, gravity: 'center' }])
        .png()
        .toFile(archivo + '.tmp');
      const { renameSync } = await import('node:fs');
      renameSync(archivo + '.tmp', archivo);
      continue;
    } else continue;
    await sharp(imagen).png().toFile(archivo + '.tmp');
    const { renameSync } = await import('node:fs');
    renameSync(archivo + '.tmp', archivo);
  }
}
console.log('✓ íconos y pantalla de inicio del APK');
