import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: '/PWA-local/',
  // BORRAR EN A5: página aislada de prueba SQLite, sin enlaces desde la app.
  input: {
    main: 'index.html',
    sqlitePoc: 'src/storage/sqlite/index.html',
  },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // La constitución exige que el manifest y el Service Worker los genere
      // vite-plugin-pwa. No se crean archivos manuales en public/.
      injectRegister: false,
      manifestFilename: 'manifest.json',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        id: '.',
        name: 'Licorería',
        short_name: 'Licorería',
        description: 'Gestión de inventario y ventas para licorería',
        lang: 'es-BO',
        dir: 'ltr',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        orientation: 'any',
        background_color: '#fffbeb', // amber-50
        theme_color: '#d97706', // amber-600
        categories: ['business', 'productivity'],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,json,wasm}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Los recursos propios se sirven primero desde caché, sin red.
            urlPattern: ({ request, url }) =>
              url.origin === self.location.origin &&
              ['document', 'script', 'style', 'image', 'font'].includes(request.destination),
            handler: 'CacheFirst',
            options: {
              cacheName: 'licoreria-static-v1',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    exclude: [...configDefaults.exclude, '.kilo/**', '.worktrees/**'],
    // PBKDF2 consume CPU y con varios archivos en paralelo agota el timeout
    // de 5 s. Se ejecuta un archivo a la vez y se deja margen para equipos lentos.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
})
