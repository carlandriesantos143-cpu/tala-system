import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: string) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

export default defineConfig({
  plugins: [
    figmaAssetResolver(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        name: 'TALA: Offline Health Guide',
        short_name: 'TALA',
        description: 'Offline-first Philippine health guidance, symptom triage, and nationwide emergency hotlines.',
        theme_color: '#0F766E',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/app',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],

        screenshots: [
          {
            src: '/screenshot-mobile.png',
            sizes: '804x683',
            type: 'image/png',
            form_factor: 'narrow',
          },
          {
            src: '/screenshot-desktop.png',
            sizes: '852x522',
            type: 'image/png',
            form_factor: 'wide',
          },
        ],
      },
      workbox: {
        // Precache core resident offline app shell only; exclude heavy manifest-only
        // screenshots, .ico, and lazy-loaded admin/chart chunks so mobile residents
        // never download Recharts or admin bundles during SW install.
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        globIgnores: [
          '**/screenshot-*.png',
          '**/*.ico',
          '**/StarIcon-green.svg',
          '**/star-icon.svg',
          '**/tala-logo.svg',
          '**/dev-dist/**',
          '**/admin-charts-*.js',
          '**/adminValidation-*.js',
          '**/AdminLayout-*.js',
          '**/DashboardPage-*.js',
          '**/AnalyticsPage-*.js',
          '**/ArticlesPage-*.js',
          '**/AlertsPage-*.js',
          '**/ContactsPage-*.js',
          '**/TriagePage-*.js',
          '**/SettingsPage-*.js',
          '**/UsersPage-*.js',
          '**/AuditLogsPage-*.js',
          '**/LoginPage-*.js',
        ],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Cache lazy admin chunks on demand only when staff open /login or /admin.
            urlPattern: /\/assets\/(admin-charts|adminValidation|AdminLayout|DashboardPage|AnalyticsPage|ArticlesPage|AlertsPage|ContactsPage|TriagePage|SettingsPage|UsersPage|AuditLogsPage|LoginPage)-.+\.js$/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'tala-admin-chunks-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
            },
          },
          {
            // Cache ONLY public resident content endpoints. Intentionally excludes
            // bhw_users and authenticated admin tables to prevent shared-device leakage.
            urlPattern: /\/rest\/v1\/(health_articles|health_alerts|emergency_contacts|triage_config)/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'tala-public-content-cache',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 60 * 24,
              },
            },
          },
        ],
      },

      devOptions: {
        enabled: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (
            id.includes('recharts') ||
            id.includes('victory-vendor') ||
            id.includes('d3-')
          ) {
            return 'admin-charts';
          }
          if (id.includes('@supabase')) {
            return 'vendor-supabase';
          }
          if (id.includes('dexie')) {
            return 'vendor-dexie';
          }
          if (
            id.includes('react-router') ||
            id.includes('react-dom') ||
            /[\\/]node_modules[\\/]react[\\/]/.test(id)
          ) {
            return 'vendor-react';
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  assetsInclude: ['**/*.svg', '**/*.csv'],
  server: {
    port: 3000,
  },
})