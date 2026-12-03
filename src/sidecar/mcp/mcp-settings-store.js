import fs from 'node:fs'
import path from 'node:path'

// Настройки MCP-сервера (каталог данных/mcp.json): включён ли сервер, порт, интерфейс
// привязки и Bearer-токен. Отдельно от подключений — это настройки приложения,
// а не секрет подключения.
const DEFAULTS = {
  enabled: false,
  port: 4405,
  host: '127.0.0.1',
  token: ''
}

function normalize(s) {
  const port = Number(s && s.port)
  return {
    enabled: !!(s && s.enabled),
    port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : DEFAULTS.port,
    host: String((s && s.host !== undefined ? s.host : DEFAULTS.host)).trim(),
    token: String((s && s.token) ?? '')
  }
}

export class McpSettingsStore {
  constructor(paths) {
    this.paths = paths
  }

  file() {
    return this.paths.file('mcp.json')
  }

  get() {
    try {
      return normalize(JSON.parse(fs.readFileSync(this.file(), 'utf8')))
    } catch {
      return { ...DEFAULTS }
    }
  }

  save(next) {
    const item = normalize(next)
    fs.mkdirSync(path.dirname(this.file()), { recursive: true })
    fs.writeFileSync(this.file(), JSON.stringify(item, null, 2), 'utf8')
    return item
  }
}
