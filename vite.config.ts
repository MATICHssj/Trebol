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

type Sitio = 'clientes' | 'equipo';
// En la versión web hay dos sitios con el mismo código:
//  - clientes: «Trébol Agencias», el catálogo, en la dirección principal (BASE_WEB)
//  - equipo:   «Grupo Trébol», la app del personal (instalable), en BASE_WEB + 'equipo/'
const BASE_CLIENTES = BASE_WEB;
const BASE_EQUIPO = `${BASE_WEB}equipo/`;
// Dirección completa del sitio (para las vistas previas al compartir un enlace)
const ORIGEN = process.env.SITIO_ORIGEN ?? 'https://matichssj.github.io';

const META: Record<Sitio, { titulo: string; descripcion: string }> = {
  clientes: {
    titulo: 'Trébol Agencias · Autos nuevos y seminuevos | Grupo Trébol',
    descripcion: 'Catálogo de autos nuevos y seminuevos de las agencias de Grupo Trébol: precios, ofertas, promociones y cómo llegar.',
  },
  equipo: {
    titulo: 'Grupo Trébol · Equipo',
    descripcion: 'App del equipo de Grupo Trébol: dónde está cada carro, quién lo movió y en qué estado está.',
  },
};

/** Ajustes de cada sitio: título, vista previa al compartir, no aparecer en buscadores (por ahora), verse como app y rutas directas. */
function ajustesWeb(sitio: Sitio): Plugin {
  const base = sitio === 'clientes' ? BASE_CLIENTES : BASE_EQUIPO;
  const m = META[sitio];
  const outDir = path.resolve(sitio === 'clientes' ? 'dist-web' : 'dist-web/equipo');
  return {
    name: 'trebol-web',
    transformIndexHtml: (html) =>
      html
        .replace(/\s*<meta\s+name="claude:search"[\s\S]*?\/>/, '')
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${m.titulo}</title>`)
        .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${m.descripcion}" />`)
        .replace(
          '</head>',
          [
            // Beta con datos de ejemplo: fuera de los buscadores hasta que el catálogo tenga autos reales
            '<meta name="robots" content="noindex, nofollow" />',
            `<meta property="og:site_name" content="${sitio === 'clientes' ? 'Trébol Agencias' : 'Grupo Trébol'}" />`,
            `<meta property="og:title" content="${m.titulo}" />`,
            `<meta property="og:description" content="${m.descripcion}" />`,
            `<meta property="og:image" content="${ORIGEN}${base}icono-512.png" />`,
            `<meta property="og:url" content="${ORIGEN}${base}" />`,
            '<meta property="og:type" content="website" />',
            '<meta property="og:locale" content="es_MX" />',
            ...(sitio === 'equipo'
              ? [
                  '<meta name="mobile-web-app-capable" content="yes" />',
                  '<meta name="apple-mobile-web-app-capable" content="yes" />',
                  '<meta name="apple-mobile-web-app-title" content="Grupo Trébol" />',
                  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
                ]
              : []),
          ]
            .map((x) => `    ${x}\n`)
            .join('') + '  </head>',
        ),
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: 'User-agent: *\nDisallow: /\n' });
    },
    closeBundle() {
      if (!fs.existsSync(path.join(outDir, 'index.html'))) return;
      if (sitio === 'clientes') {
        // GitHub Pages responde 404.html a cualquier ruta que no exista: con el catálogo ahí, los QR (/c/…) abren.
        // Si la ruta es de la app del equipo, se la pasa para que la abra ella.
        const redirigir = `<script>(function(){var b=${JSON.stringify(BASE_EQUIPO)},p=location.pathname;if(p.indexOf(b)===0&&p!==b){location.replace(b+'?ir='+encodeURIComponent(p.slice(b.length-1)+location.search+location.hash));}})();</script>`;
        const html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8').replace('<head>', `<head>\n    ${redirigir}`);
        fs.writeFileSync(path.join(outDir, '404.html'), html);
      } else {
        // La página de instalar es la que más se comparte: que exista de verdad (responde 200, también en vistas previas)
        fs.mkdirSync(path.join(outDir, 'instalar'), { recursive: true });
        fs.copyFileSync(path.join(outDir, 'index.html'), path.join(outDir, 'instalar', 'index.html'));
      }
    },
  };
}

function web(sitio: Sitio): UserConfig {
  const base = sitio === 'clientes' ? BASE_CLIENTES : BASE_EQUIPO;
  return {
    base,
    define: {
      'import.meta.env.VITE_VERSION': JSON.stringify(process.env.npm_package_version ?? '0.9.0'),
      'import.meta.env.VITE_FECHA': JSON.stringify(new Date().toISOString()),
      'import.meta.env.VITE_COMMIT': JSON.stringify(commit),
      'import.meta.env.VITE_SITIO': JSON.stringify(sitio),
      'import.meta.env.VITE_BASE_CLIENTES': JSON.stringify(BASE_CLIENTES),
      'import.meta.env.VITE_BASE_EQUIPO': JSON.stringify(BASE_EQUIPO),
    },
    plugins: [
      react(),
      tailwindcss(),
      ajustesWeb(sitio),
      sitio === 'clientes'
        ? // El catálogo es una página normal (no se instala). Este sw.js retira el de la versión anterior, que vivía aquí.
          VitePWA({ selfDestroying: true, injectRegister: false, manifest: false })
        : VitePWA({
            // La app avisa cuando hay versión nueva y se actualiza al tocar «Actualizar» (el registro lo hace la app).
            registerType: 'prompt',
            injectRegister: false,
            includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
            manifest: {
              id: BASE_EQUIPO,
              name: 'Grupo Trébol',
              short_name: 'Grupo Trébol',
              description: META.equipo.descripcion,
              lang: 'es-MX',
              start_url: BASE_EQUIPO,
              scope: BASE_EQUIPO,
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
              // El servidor de la demo (con su base de datos) pesa ~1.5 MB: se guarda para usarla sin internet.
              maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
              cleanupOutdatedCaches: true,
            },
          }),
    ],
    // El catálogo va primero y vacía dist-web; la app del equipo se construye después dentro de dist-web/equipo
    build: { outDir: sitio === 'clientes' ? 'dist-web' : 'dist-web/equipo', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  };
}

export default defineConfig(({ mode }) => (mode === 'demo' && process.env.VITE_WEB === '1' ? web(process.env.VITE_SITIO === 'clientes' ? 'clientes' : 'equipo') : mode === 'demo' ? demo : {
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
