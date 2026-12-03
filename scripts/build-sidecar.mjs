// Сборка sidecar'а в один файл для ресурсов приложения: dist/sidecar/index.js.
// Dev в этом не нуждается: Tauri-оболочка в debug-сборке запускает
// src/sidecar/index.js напрямую (node), и правки применяются без сборки.
//
// SSR-режим vite = node-таргет: builtins (node:*) остаются внешними, а
// прикладные зависимости (ws, express, MCP SDK, vrack2-remote, zod)
// упаковываются — в собранном приложении node_modules рядом нет.
import { build } from 'vite'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(import.meta.url), '../..')
const outDir = resolve(root, 'dist/sidecar')

await build({
  configFile: false,
  logLevel: 'warn',
  build: {
    ssr: resolve(root, 'src/sidecar/index.js'),
    outDir,
    emptyOutDir: true,
    minify: false,
    rollupOptions: {
      external: ['bufferutil', 'utf-8-validate'],
      output: {
        format: 'esm',
        entryFileNames: 'index.js',
        // import() внутри McpServer обязан остаться в одном файле.
        codeSplitting: false
      }
    }
  },
  ssr: { noExternal: true }
})

// Ресурсный каталог лежит вне нашего пакета, поэтому «это ESM» должно быть
// сказано на месте: иначе node прочитает index.js как CJS и упадёт на import.
fs.writeFileSync(
  resolve(outDir, 'package.json'),
  JSON.stringify({ type: 'module', private: true }, null, 2) + '\n',
  'utf8'
)

const size = fs.statSync(resolve(outDir, 'index.js')).size
process.stdout.write(`sidecar bundle: dist/sidecar/index.js (${Math.round(size / 1024)} KB)\n`)
