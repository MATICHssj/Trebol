import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { VitePWA, type ManifestOptions } from 'vite-plugin-pwa';
import type { Cliente } from './shared/cliente.ts';
import { variablesDeColor } from './shared/colores.ts';
import { iconoSvg } from './shared/emblema.ts';
import { PRODUCTO } from './shared/producto.ts';

// Cliente para el que se compila: CLIENTE=<id> toma clientes/<id>.json. Sin valor, la versión para enseñar («Tu Agencia»).
const ID = process.env.CLIENTE || 'tu-agencia';
const ficha = path.resolve('clientes', `${ID}.json`);
if (!/^[a-z0-9-]+$/.test(ID) || !fs.existsSync(ficha)) {
  const hay = fs.readdirSync('clientes').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).join(', ');
  throw new Error(`No existe clientes/${ID}.json. Clientes: ${hay}`);
}
const CLIENTE = { ...JSON.parse(fs.readFileSync(ficha, 'utf8')), logo: await logoDe(ID) } as Cliente;
if (CLIENTE.id !== ID) throw new Error(`En clientes/${ID}.json el «id» debe ser «${ID}»`);

/** El logo del cliente (clientes/<id>.png, .jpg, .webp o .svg), reducido a lo que se ve en la app. null si no hay. */
async function logoDe(id: string): Promise<string | null> {
  const archivo = ['png', 'jpg', 'jpeg', 'webp', 'svg'].map((e) => path.resolve('clientes', `${id}.${e}`)).find((f) => fs.existsSync(f));
  if (!archivo) return null;
  const png = await sharp(archivo).trim().resize({ width: 480, height: 240, fit: 'inside', withoutEnlargement: !archivo.endsWith('.svg') }).png({ palette: true }).toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

const TONOS = variablesDeColor(CLIENTE.color, CLIENTE.acento);
const DESCRIPCION = CLIENTE.aviso ?? `${PRODUCTO.lema}: la app del personal de ${CLIENTE.nombre}.`;
// En la vista previa del enlace debe quedar claro que es una demostración
const TITULO = CLIENTE.aviso ? `${CLIENTE.nombre} (demostración)` : CLIENTE.nombre;
const icono = (o: { tam?: number; completo?: boolean; escala?: number } = {}) =>
  iconoSvg({ emblema: CLIENTE.emblema, nombre: CLIENTE.nombre, fondo: TONOS['--color-marca-700'], ...o });

const VERSION = process.env.npm_package_version ?? '0.0.0';
const commit = (process.env.GITHUB_SHA ?? '').slice(0, 7) || (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return '';
  }
})();

// Dirección de la versión web beta: el sitio gratuito de GitHub Pages, sin dominio propio
const RAIZ_WEB = process.env.BASE_WEB ?? '/Trebol/';
// Demo de un cliente con su propia dirección dentro del mismo sitio: SUBSITIO=demo-<id> (siempre «demo-…»; ver build:web:trebol)
const SUBSITIO = process.env.SUBSITIO ?? '';
if (SUBSITIO && !/^demo-[a-z0-9-]+$/.test(SUBSITIO)) throw new Error('SUBSITIO debe ser como «demo-trebol»');
const BASE_WEB = SUBSITIO ? `${RAIZ_WEB}${SUBSITIO}/` : RAIZ_WEB;
const SALIDA_WEB = path.join('dist-web', SUBSITIO);
const ORIGEN = process.env.SITIO_ORIGEN ?? 'https://matichssj.github.io';
const SITIO = `${ORIGEN}${BASE_WEB}`;

const escapar = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Nombre, ícono y colores del cliente en index.html; los íconos de la app se dibujan aquí con su emblema y su color. */
function cliente(o: { base: string; iconos: boolean; publicada?: boolean; avisos?: boolean }): Plugin {
  return {
    name: 'cliente',
    transformIndexHtml: (html) => ({
      html: html
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapar(CLIENTE.nombre)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${escapar(DESCRIPCION)}`)
        .replace(/(<meta name="theme-color" content=")[^"]*/, `$1${TONOS['--color-marca-800']}`),
      tags: [
        { tag: 'link', attrs: { rel: 'icon', type: 'image/svg+xml', href: `data:image/svg+xml,${encodeURIComponent(icono())}` } },
        ...(o.iconos ? [{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${o.base}apple-touch-icon.png` } }] : []),
        // La app es para el personal: fuera de los buscadores
        { tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' } },
        ...(o.publicada
          ? [
              ['og:site_name', TITULO],
              ['og:title', TITULO],
              ['og:description', DESCRIPCION],
              ['og:image', `${SITIO}icono-512.png`],
              ['og:type', 'website'],
              ['og:locale', 'es_MX'],
            ].map(([property, content]) => ({ tag: 'meta', attrs: { property, content } }))
          : []),
        { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' } },
        { tag: 'meta', attrs: { name: 'apple-mobile-web-app-title', content: CLIENTE.corto } },
        // Colores desde el primer instante, antes de que cargue la app
        { tag: 'style', children: `:root{${Object.entries(TONOS).map(([k, v]) => `${k}:${v}`).join(';')}}` },
        // Al final de <head>: el charset debe ir en los primeros 1024 bytes
      ].map((t) => ({ ...t, injectTo: 'head' as const })),
    }),
    async generateBundle() {
      if (!o.iconos || (this.environment && this.environment.name !== 'client')) return;
      for (const [fileName, ajustes] of [
        ['icono-192.png', { tam: 192 }],
        ['icono-512.png', { tam: 512 }],
        ['icono-maskable-512.png', { tam: 512, completo: true, escala: 0.8 }],
        ['apple-touch-icon.png', { tam: 180, completo: true, escala: 0.9 }],
      ] as const) {
        this.emitFile({ type: 'asset', fileName, source: await sharp(Buffer.from(icono(ajustes))).png().toBuffer() });
      }
      if (o.avisos) this.emitFile({ type: 'asset', fileName: 'avisos-sw.js', source: fs.readFileSync('src/avisos-sw.js', 'utf8') });
      // Cloudflare: nadie mete la app dentro de otra página, y siempre por conexión segura
      this.emitFile({ type: 'asset', fileName: '_headers', source: '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Strict-Transport-Security: max-age=31536000\n' });
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' });
    },
  };
}

const manifiesto = (base: string): Partial<ManifestOptions> => ({
  id: base,
  name: CLIENTE.nombre,
  short_name: CLIENTE.corto,
  description: DESCRIPCION,
  lang: 'es-MX',
  start_url: base,
  scope: base,
  display: 'standalone',
  orientation: 'any',
  background_color: TONOS['--color-marca-800'],
  theme_color: TONOS['--color-marca-800'],
  categories: ['business', 'productivity'],
  icons: [
    { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
    { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
});

// Lo mismo en todas las versiones
const comun: UserConfig = {
  define: { __CLIENTE__: JSON.stringify(CLIENTE), 'import.meta.env.VITE_SITIO': JSON.stringify(SITIO) },
  resolve: { alias: { '#mapa-base': path.resolve('src/mapa', `base-${CLIENTE.mapa.base}.json`) } },
};

// `vite build --mode demo`: demostración. El servidor y la base de datos corren dentro del navegador; sin Cloudflare ni
// service worker, con rutas relativas. Con UN_ARCHIVO=1 todo queda dentro de un solo index.html (scripts/demo.mjs lo junta).
const UN_ARCHIVO = process.env.UN_ARCHIVO === '1';
const demo: UserConfig = {
  ...comun,
  base: './',
  plugins: [react(), tailwindcss(), cliente({ base: './', iconos: false })],
  build: {
    outDir: 'dist-demo',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
    ...(UN_ARCHIVO
      ? { assetsInlineLimit: 50_000_000, cssCodeSplit: false, copyPublicDir: false, rollupOptions: { output: { inlineDynamicImports: true } } }
      : {}),
  },
};

/**
 * Páginas extra del sitio publicado. GitHub Pages responde 404.html a cualquier ruta que no exista: con la app ahí,
 * abren los QR (/c/…). La app antes vivía en /equipo/: esa dirección lleva a la nueva y retira la versión instalada.
 */
function paginasWeb(): Plugin {
  return {
    name: 'paginas-web',
    closeBundle() {
      const salida = path.resolve(SALIDA_WEB);
      const inicio = path.join(salida, 'index.html');
      if (!fs.existsSync(inicio)) return;
      const html = fs.readFileSync(inicio, 'utf8');
      // Demos de clientes: 404.html es uno para todo el sitio, así que sus direcciones internas se pasan a su propio inicio
      if (SUBSITIO) {
        const volver = '<script>(function(){var r=new URLSearchParams(location.search).get("ir");if(r!==null)history.replaceState(null,"",location.pathname+r.replace(/^\\/+/,"")+location.hash)})()</script>';
        const propio = html.replace('<head>', `<head>\n    ${volver}`);
        fs.writeFileSync(inicio, propio);
        fs.mkdirSync(path.join(salida, 'instalar'), { recursive: true });
        fs.writeFileSync(path.join(salida, 'instalar', 'index.html'), propio);
        return;
      }
      const deCliente = `<script>(function(){var m=location.pathname.slice(${RAIZ_WEB.length}).match(/^(demo-[a-z0-9-]+)\\/(.+)$/);if(m)location.replace(${JSON.stringify(RAIZ_WEB)}+m[1]+"/?ir="+encodeURIComponent(m[2]+location.search)+location.hash)})()</script>`;
      const mudanza = `${deCliente}<script>(function(){var v=${JSON.stringify(`${BASE_WEB}equipo/`)},p=location.pathname;if(p.indexOf(v)===0)location.replace(${JSON.stringify(BASE_WEB)}+p.slice(v.length)+location.search+location.hash)})()</script>`;
      fs.writeFileSync(path.join(salida, '404.html'), html.replace('<head>', `<head>\n    ${mudanza}`));
      // La página de instalar es la que más se comparte: que exista de verdad (responde 200, también en vistas previas)
      fs.mkdirSync(path.join(salida, 'instalar'), { recursive: true });
      fs.writeFileSync(path.join(salida, 'instalar', 'index.html'), html);
      fs.mkdirSync(path.join(salida, 'equipo'), { recursive: true });
      fs.writeFileSync(
        path.join(salida, 'equipo', 'index.html'),
        `<!doctype html><html lang="es-MX"><meta charset="UTF-8"><meta name="robots" content="noindex"><title>La app cambió de dirección</title><meta http-equiv="refresh" content="0;url=${BASE_WEB}"><a href="${BASE_WEB}">Abrir la app</a></html>\n`,
      );
      fs.writeFileSync(
        path.join(salida, 'equipo', 'sw.js'),
        `// La app se mudó a ${BASE_WEB}: este archivo retira la versión que quedó guardada en los teléfonos.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (c.includes('/equipo/')) await caches.delete(c);
  await self.registration.unregister();
  for (const v of await self.clients.matchAll({ type: 'window' })) v.navigate(${JSON.stringify(BASE_WEB)});
})()));
`,
      );
    },
  };
}

// `VITE_WEB=1 vite build --mode demo`: versión web beta publicada. Es la misma demo, pero con su propia dirección,
// instalable como app (PWA) y que avisa cuando hay versión nueva.
const web: UserConfig = {
  ...comun,
  base: BASE_WEB,
  define: {
    ...comun.define,
    'import.meta.env.VITE_VERSION': JSON.stringify(VERSION),
    'import.meta.env.VITE_FECHA': JSON.stringify(new Date().toISOString()),
    'import.meta.env.VITE_COMMIT': JSON.stringify(commit),
  },
  plugins: [
    react(),
    tailwindcss(),
    cliente({ base: BASE_WEB, iconos: true, publicada: true }),
    VitePWA({
      // El registro lo hace la app (src/componentes/Actualizacion.tsx): quien solo escanea un QR no la guarda en su teléfono
      registerType: 'prompt',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: manifiesto(BASE_WEB),
      workbox: {
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [new RegExp(`^${BASE_WEB}(equipo|demo-[a-z0-9-]+)(/|$)`)],
        globPatterns: ['**/*.{js,css,html,png,woff2,wasm}'],
        // El servidor de la demo (con su base de datos) pesa ~1.5 MB: se guarda para usarla sin internet.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // La demo se actualiza sola al abrirla: quien recibió el link siempre ve la última
        skipWaiting: true,
        // Limpiaría también lo guardado por las demos de clientes, que viven dentro de esta misma dirección
        cleanupOutdatedCaches: false,
      },
    }),
    paginasWeb(),
  ],
  build: { outDir: SALIDA_WEB, emptyOutDir: true, chunkSizeWarningLimit: 4000 },
};

// `vite build`: la versión real, en Cloudflare (worker/ + D1).
const real: UserConfig = {
  ...comun,
  plugins: [
    react(),
    tailwindcss(),
    cliente({ base: '/', iconos: true, avisos: true }),
    cloudflare(process.env.WRANGLER_CONFIG ? { configPath: process.env.WRANGLER_CONFIG } : {}),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeManifestIcons: false,
      manifest: manifiesto('/'),
      workbox: {
        navigateFallback: '/index.html',
        // Notificaciones en el celular (src/avisos-sw.js)
        importScripts: ['avisos-sw.js'],
        globIgnores: ['avisos-sw.js'],
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,png,woff2,wasm}'],
      },
    }),
  ],
};

export default defineConfig(({ mode }) => (mode !== 'demo' ? real : process.env.VITE_WEB === '1' ? web : demo));
