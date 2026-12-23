import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

const PROD_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self'"

// Development'a özgü CSP istisnası: React Fast Refresh preamble'ı satır içi
// script olarak enjekte edilir ve Vite HMR websocket bağlantısı gerekir.
// Bu yalnızca `apply: 'serve'` (dev sunucusu) ile çalışır; production CSP
// (index.html içindeki meta etiketi) gevşetilmez.
const DEV_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; connect-src 'self' ws://localhost:* http://localhost:*"

const devOnlyCsp: Plugin = {
  name: 'dev-only-csp',
  apply: 'serve',
  transformIndexHtml(html) {
    return html.replace(PROD_CSP, DEV_CSP)
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs'
        }
      }
    }
  },
  renderer: {
    plugins: [react(), devOnlyCsp],
    resolve: {
      alias: {
        '@renderer': resolve(import.meta.dirname, 'src/renderer/src')
      }
    }
  }
})
