// Self-contained бинарник sidecar'а: bun компилирует собранный vite-бандл в
// исполняемый файл, и на машине пользователя больше не нужен Node.
// Таргет: --target <bun-…>, иначе TAURI_ENV_TARGET_TRIPLE (tauri подставляет
// его в beforeBuildCommand — так кросс-сборка получает бинарник под цель, а не
// под машину сборки), иначе текущая платформа.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const BUN_ARCH = { x86_64: 'x64', aarch64: 'arm64' }
const BUN_PLATFORM = { darwin: 'darwin', windows: 'windows', linux: 'linux' }
const ALL_TARGETS = [
  'bun-darwin-arm64',
  'bun-darwin-x64',
  'bun-windows-x64',
  'bun-windows-arm64',
  'bun-linux-x64',
  'bun-linux-arm64'
]

class SidecarBinaryBuilder {
  constructor(root = resolve(fileURLToPath(import.meta.url), '../..')) {
    this.entry = resolve(root, 'dist/sidecar/index.js')
    this.binDir = resolve(root, 'src-tauri/binaries')
    this.distDir = resolve(root, 'dist/sidecar-bin')
  }

  static targetFromArgv(argv) {
    const flag = argv.find((a) => a.startsWith('--target'))
    const value = flag?.includes('=')
      ? flag.slice(flag.indexOf('=') + 1)
      : flag
        ? argv[argv.indexOf(flag) + 1]
        : null
    return value ? normalizeTarget(value) : null
  }

  // x86_64-pc-windows-msvc / aarch64-apple-darwin / x86_64-unknown-linux-gnu
  static targetFromTriple(triple) {
    const [arch, , platform] = String(triple || '').split('-')
    const os = BUN_PLATFORM[platform]
    const cpu = BUN_ARCH[arch]
    return os && cpu ? `bun-${os}-${cpu}` : null
  }

  static hostTarget() {
    const os = BUN_PLATFORM[process.platform]
    const cpu = BUN_ARCH[process.arch === 'arm64' ? 'aarch64' : 'x86_64']
    return os && cpu ? `bun-${os}-${cpu}` : null
  }

  // Ресурсы копируются каталогом: рядом не должно оставаться бинарников других
  // платформ (каждый ~100 MB).
  clean(dir) {
    fs.mkdirSync(dir, { recursive: true })
    for (const name of fs.readdirSync(dir)) {
      if (name.startsWith('vrack2-sidecar')) fs.rmSync(resolve(dir, name))
    }
  }

  compile(target, outFile) {
    const args = ['build', '--compile', `--target=${target}`, this.entry, '--outfile', outFile]
    const run = spawnSync('bun', args, { stdio: 'inherit' })
    if (run.status !== 0) {
      throw new Error(`bun build --compile --target=${target} завершился с кодом ${run.status}`)
    }
    fs.chmodSync(outFile, 0o755)
    return fs.statSync(outFile).size
  }

  run(argv = process.argv.slice(2)) {
    if (!fs.existsSync(this.entry)) {
      throw new Error('нет dist/sidecar/index.js — сначала выполните npm run build:sidecar')
    }
    if (argv.includes('--all')) {
      fs.mkdirSync(this.distDir, { recursive: true })
      for (const target of ALL_TARGETS) {
        const out = resolve(this.distDir, executable('vrack2-sidecar', target))
        const size = this.compile(target, out)
        process.stdout.write(`  ${target.padEnd(18)} ${Math.round(size / 1024 / 1024)} MB\n`)
      }
      return
    }
    const target =
      SidecarBinaryBuilder.targetFromArgv(argv) ||
      SidecarBinaryBuilder.targetFromTriple(process.env.TAURI_ENV_TARGET_TRIPLE) ||
      SidecarBinaryBuilder.hostTarget()
    if (!target) {
      throw new Error(`неизвестный таргет: ${process.env.TAURI_ENV_TARGET_TRIPLE || process.platform}`)
    }
    this.clean(this.binDir)
    const out = resolve(this.binDir, executable('vrack2-sidecar', target))
    const size = this.compile(target, out)
    process.stdout.write(
      `sidecar binary: src-tauri/binaries/${executable('vrack2-sidecar', target)} (${target}, ${Math.round(size / 1024 / 1024)} MB)\n`
    )
  }
}

// bun сам дописывает .exe windows-целям — имя файла должно совпадать, иначе
// оболочка не найдёт бинарник.
function executable(name, target) {
  return target.startsWith('bun-windows') ? `${name}.exe` : name
}

function normalizeTarget(value) {
  if (value.startsWith('bun-')) return value
  return SidecarBinaryBuilder.targetFromTriple(value) || value
}

new SidecarBinaryBuilder().run()
