import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type UserConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// `vite build --mode demo`: versión de demostración (artefacto). El servidor y la base de datos
// corren dentro del navegador; sin Cloudflare ni service worker, con rutas relativas.
const demo: UserConfig = {
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist-demo', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
};

export default defineConfig(({ mode }) => (mode === 'demo' ? demo : {
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Trébol · Inventario de carros',
        short_name: 'Trébol',
        description: 'Dónde está cada carro, quién lo movió y en qué estado está.',
        lang: 'es-MX',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f7f5',
        theme_color: '#0f5132',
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
