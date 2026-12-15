import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// `vite build --mode demo`: versión de demostración (artefacto). El servidor y la base de datos
// corren dentro del navegador; sin Cloudflare ni service worker, con rutas relativas.
const demo: UserConfig = {
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist-demo', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
};

// `VITE_WEB=1 vite build --mode demo`: versión web beta publicada. Es la misma demo (datos de ejemplo en el
// navegador), pero con su propia dirección, instalable como app (PWA) y que avisa cuando hay versión nueva.
const BASE_WEB = process.env.BASE_WEB ?? '/Trebol/';
const commit = (process.env.GITHUB_SHA ?? '').slice(0, 7) || (() => {
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return '';
  }
})();

/** Ajustes de la versión web: no aparecer en buscadores, verse como app en iPhone y abrir rutas directas. */
const ajustesWeb: Plugin = {
  name: 'trebol-web',
  transformIndexHtml: (html) =>
    html
      .replace(/\s*<meta\s+name="claude:search"[\s\S]*?\/>/, '')
      .replace(
        '</head>',
        `    <meta name="robots" content="noindex, nofollow" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Trébol" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  </head>`,
      ),
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' });
  },
  // GitHub Pages responde 404.html a cualquier ruta que no exista: con la app ahí, los enlaces directos (y los QR) funcionan.
  closeBundle() {
    const dir = path.resolve('dist-web');
    if (!fs.existsSync(path.join(dir, 'index.html'))) return;
    fs.copyFileSync(path.join(dir, 'index.html'), path.join(dir, '404.html'));
    // La página de instalar es la que más se comparte: que exista de verdad (responde 200, también en vistas previas)
    fs.mkdirSync(path.join(dir, 'instalar'), { recursive: true });
    fs.copyFileSync(path.join(dir, 'index.html'), path.join(dir, 'instalar', 'index.html'));
  },
};

const web: UserConfig = {
  base: BASE_WEB,
  define: {
    'import.meta.env.VITE_VERSION': JSON.stringify(process.env.npm_package_version ?? '0.9.0'),
    'import.meta.env.VITE_FECHA': JSON.stringify(new Date().toISOString()),
    'import.meta.env.VITE_COMMIT': JSON.stringify(commit),
  },
  plugins: [
    react(),
    tailwindcss(),
    ajustesWeb,
    VitePWA({
      // La app avisa cuando hay versión nueva y se actualiza al tocar «Actualizar» (el registro lo hace la app).
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: BASE_WEB,
        name: 'Trébol · Inventario (beta)',
        short_name: 'Trébol',
        description: 'Dónde está cada carro, quién lo movió y en qué estado está.',
        lang: 'es-MX',
        start_url: BASE_WEB,
        scope: BASE_WEB,
        display: 'standalone',
        display_override: ['standalone'],
        orientation: 'any',
        background_color: '#12408a',
        theme_color: '#12408a',
        categories: ['business', 'productivity'],
        icons: [
          { src: 'icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['404.html'],
        // El servidor de la demo (con su base de datos) pesa ~1.5 MB: se guarda para usarla sin internet.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: { outDir: 'dist-web', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
};

export default defineConfig(({ mode }) => (mode === 'demo' && process.env.VITE_WEB === '1' ? web : mode === 'demo' ? demo : {
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Grupo Trébol · Inventario',
        short_name: 'Trébol',
        description: 'Dónde está cada carro, quién lo movió y en qué estado está.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f3f6fb',
        theme_color: '#12408a',
        icons: [
          { src: '/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icono-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/descargas\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['descargas/**'],
      },
    }),
  ],
}));
