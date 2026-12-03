import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// Только renderer: main-процесса больше нет, его роль — Node-sidecar
// (src/sidecar, запускается отдельно) и Rust-оболочка (src-tauri).
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/renderer'),
  envPrefix: ['VITE_', 'TAURI_'],
  resolve: {
    alias: { '@': resolve(import.meta.dirname, 'src/renderer/src') }
  },
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1'
  },
  plugins: [vue()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist/renderer'),
    emptyOutDir: true,
    target: 'es2022'
  }
})
