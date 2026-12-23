// Íconos y pantalla de inicio del APK con el emblema y el color del cliente, en las medidas de la plantilla de Capacitor.
// Uso: CLIENTE=<id> node scripts/iconos-android.mjs
import sharp from 'sharp';
import { readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { variablesDeColor } from '../shared/colores.ts';
import { emblemaSvg } from '../shared/emblema.ts';

const cliente = JSON.parse(readFileSync(`clientes/${process.env.CLIENTE || 'tu-agencia'}.json`, 'utf8'));
const RES = 'android/app/src/main/res';
const FONDO = variablesDeColor(cliente.color, cliente.acento)['--color-marca-700'];
const emblema = (escala) =>
  `<g transform="translate(50 50) scale(${escala})">${emblemaSvg(cliente.logo ? 'iniciales' : cliente.emblema, cliente.nombre, '#ffffff')}</g>`;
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
    if (nombre === 'ic_launcher.png') imagen = svg(w, h, `<rect width="100" height="100" rx="22" fill="${FONDO}"/>${emblema(1.02)}`);
    else if (nombre === 'ic_launcher_round.png') imagen = svg(w, h, `<circle cx="50" cy="50" r="50" fill="${FONDO}"/>${emblema(0.95)}`);
    else if (nombre === 'ic_launcher_foreground.png') imagen = svg(w, h, emblema(0.72)); // zona segura del ícono adaptable
    else if (nombre === 'splash.png') {
      // Fondo del color de la agencia con el emblema al centro (sin deformar en pantallas apaisadas)
      const lado = Math.round(Math.min(w, h) * 0.28);
      const centro = await sharp(svg(lado, lado, emblema(1.05))).png().toBuffer();
      await sharp({ create: { width: w, height: h, channels: 4, background: FONDO } })
        .composite([{ input: centro, gravity: 'center' }])
        .png()
        .toFile(archivo + '.tmp');
      renameSync(archivo + '.tmp', archivo);
      continue;
    } else continue;
    await sharp(imagen).png().toFile(archivo + '.tmp');
    renameSync(archivo + '.tmp', archivo);
  }
}
console.log('✓ íconos y pantalla de inicio del APK');
