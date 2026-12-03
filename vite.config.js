import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const { version: APP_VERSION } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// Mesmo carimbo no bundle e no version.json: um redeploy com a mesma versão também é detectado.
const BUILT_AT = new Date().toISOString()

// Emite dist/version.json no build e o serve no dev, para "Verificar atualizações".
function versionJson() {
  const corpo = () => JSON.stringify({ version: APP_VERSION, builtAt: BUILT_AT })
  return {
    name: 'fluire-version-json',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-store')
        res.end(corpo())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: corpo() })
    },
  }
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
    __APP_BUILT_AT__: JSON.stringify(BUILT_AT),
  },
  plugins: [
    react(),
    versionJson(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png'],
      manifest: {
        name: 'Fluire',
        short_name: 'Fluire',
        description: 'Sistema de Gestão de Aulas',
        theme_color: '#eca31d',
        background_color: '#f4dcb4',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
      },
    }),
  ],
  build: {
    // CSS continua num arquivo só: dividir por tela mudaria a ordem da cascata.
    cssCodeSplit: false,
    rolldownOptions: {
      output: {
        // Vendors em arquivos próprios, com cache longo; os gráficos só descem com o Financeiro.
        // A prioridade impede que o React (também usado pelos gráficos) vá parar no chunk deles.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', priority: 30, test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/ },
            { name: 'vendor-http', priority: 20, test: /node_modules[\\/]axios[\\/]/ },
            { name: 'vendor-charts', priority: 10, test: /node_modules[\\/](recharts|victory-vendor|d3-[a-z]+)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
