import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Каталог данных приложения — замена Electron `app.getPath('userData')`.
//
// Приоритет (см. resolve): каталог, где данные уже лежат —
//   1. V2_DATA_DIR (его назначила Tauri-оболочка) — если данные уже там;
//   2. собственный каталог платформы;
//   3. унаследованный Electron-каталог «V2 Manager» — переезд на Tauri не
//      должен обнулять подключения и ключи;
// если данных нет нигде — V2_DATA_DIR, а без него собственный каталог.
export const APP_DIR = 'vrack2-manager'
export const LEGACY_DIR = 'V2 Manager'
export const CONNECTIONS_FILE = 'connections.json'

function roots(platform, env, home) {
  if (platform === 'darwin') {
    const base = path.join(home, 'Library', 'Application Support')
    return { modern: path.join(base, APP_DIR), legacy: path.join(base, LEGACY_DIR) }
  }
  if (platform === 'win32') {
    const base = env.APPDATA || path.join(home, 'AppData', 'Roaming')
    return { modern: path.join(base, APP_DIR), legacy: path.join(base, LEGACY_DIR) }
  }
  return {
    modern: path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), APP_DIR),
    legacy: path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), LEGACY_DIR)
  }
}

function populated(dir) {
  try {
    return !!dir && fs.existsSync(path.join(dir, CONNECTIONS_FILE))
  } catch {
    return false
  }
}

export class AppPaths {
  constructor(root) {
    this.root = root || AppPaths.resolve()
  }

  static resolve(env = process.env, platform = process.platform, home = os.homedir()) {
    const { modern, legacy } = roots(platform, env, home)
    const assigned = env.V2_DATA_DIR
    if (populated(assigned)) return assigned
    if (populated(modern)) return modern
    if (populated(legacy)) return legacy
    return assigned || modern
  }

  file(name) {
    return path.join(this.root, name)
  }

  ensure() {
    fs.mkdirSync(this.root, { recursive: true })
    return this.root
  }
}
