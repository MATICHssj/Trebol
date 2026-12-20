import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type UserConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Grupo de agencias (src/grupo.ts): sin valor es Grupo Trébol; VITE_GRUPO=dalton es la demostración para Grupo Dalton.
const DALTON = process.env.VITE_GRUPO === 'dalton';

// Colores de cada grupo. El código usa los de Trébol (clases de Tailwind y colores dentro de las ilustraciones); al compilar
// para otro grupo se cambian aquí por los suyos, en todos los archivos de src/ a la vez.
const PALETA_DALTON: Record<string, string> = {
  // azul de agencia → azul marino
  '#eef5ff': '#eef3f9', '#d9e8ff': '#dbe5f1', '#b5d2ff': '#b8cbe2', '#84b4fb': '#8aa6c9', '#2f74e0': '#3a6299',
  '#1f5fc8': '#2c5287', '#174ea6': '#234473', '#12408a': '#1a355b', '#0d3068': '#132a4a', '#0a2250': '#0c1c34',
  '#e8f1ff': '#e9eef6',
  // dorado → rojo coral
  '#fbf1d9': '#fde7e4', '#ecc76b': '#f3a195', '#e0b04a': '#ea7666', '#c9952e': '#d4513f', '#8a6316': '#9a2f22',
};

function paletaGrupo(): Plugin {
  const buscar = new RegExp(Object.keys(PALETA_DALTON).join('|'), 'gi');
  return {
    name: 'paleta-grupo',
    enforce: 'pre',
    transform(code, id) {
      if (!DALTON || !/\/src\/.*\.(tsx?|css)$/.test(id.split('?')[0])) return null;
      return { code: code.replace(buscar, (h) => PALETA_DALTON[h.toLowerCase()] ?? h), map: null };
    },
  };
}

// Ícono de la pestaña de la demo de Dalton: estrella genérica de cuatro puntas (no es el logo del grupo)
const ESTRELLA = 'M0 -34 L8 -8 L34 0 L8 8 L0 34 L-8 8 L-34 0 L-8 -8 Z';
const FAVICON_DALTON = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="24" fill="#1a355b"/><g transform="translate(50 50)" fill="#fff"><path d="${ESTRELLA}"/><path d="${ESTRELLA}" transform="rotate(45) scale(.6)" opacity=".55"/></g></svg>`,
)}`;

/** Demostración de Grupo Dalton: título, ícono y fuera de buscadores (es una propuesta con datos de ejemplo). */
function htmlDalton(): Plugin {
  return {
    name: 'html-dalton',
    transformIndexHtml: (html) =>
      html
        .replace(/\s*<meta\s+name="claude:search"[\s\S]*?\/>/, '')
        .replace(/<link rel="icon"[^>]*>/, `<link rel="icon" type="image/svg+xml" href="${FAVICON_DALTON}" />`)
        .replace(/\s*<link rel="apple-touch-icon"[^>]*>/, '')
        .replace(/<meta name="theme-color" content="[^"]*"/, '<meta name="theme-color" content="#1a355b"')
        .replace(/<title>[\s\S]*?<\/title>/, '<title>Grupo Dalton · Inventario (demostración)</title>')
        .replace(
          /<meta name="description" content="[^"]*"\s*\/>/,
          '<meta name="description" content="Propuesta de demostración con datos de ejemplo: dónde está cada auto de las agencias y quién lo movió. No es un sitio oficial de Grupo Dalton." />',
        )
        .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>'),
  };
}

// `vite build --mode demo`: versión de demostración (artefacto). El servidor y la base de datos
// corren dentro del navegador; sin Cloudflare ni service worker, con rutas relativas.
// Con UN_ARCHIVO=1 todo (código, estilos, letras e imágenes) queda dentro de un solo index.html (scripts/un-archivo.mjs lo junta).
const UN_ARCHIVO = process.env.UN_ARCHIVO === '1';
const demo: UserConfig = {
  base: './',
  plugins: [paletaGrupo(), react(), tailwindcss(), ...(DALTON ? [htmlDalton()] : [])],
  build: {
    outDir: DALTON ? 'dist-dalton' : 'dist-demo',
    emptyOutDir: true,
    chunkSizeWarningLimit: 6000,
    ...(UN_ARCHIVO
      ? { assetsInlineLimit: 50_000_000, cssCodeSplit: false, copyPublicDir: false, rollupOptions: { output: { inlineDynamicImports: true } } }
      : {}),
  },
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
