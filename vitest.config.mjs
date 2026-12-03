import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Renderer UI tests run in a DOM environment (happy-dom).
// Sidecar tests opt into node via a per-file docblock (@vitest-environment node).
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.js']
  }
})
