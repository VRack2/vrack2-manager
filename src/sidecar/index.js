// Точка входа sidecar'а — бывший main-процесс Electron без Electron'а.
// Здесь собирается всё приложение: хранилища, сессия, MCP-сервер, шина
// событий и WS-мост к renderer'у. Роль ipcMain.handle теперь выполняет
// BridgeServer + реестр BridgeRoutes.
import { fstatSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { AppPaths } from './app-paths.js'
import { AppInfo } from './app-info.js'
import { LaunchOptions } from './launch-options.js'
import { ConnectionsStore } from './connections-store.js'
import { EventBus } from './bridge/event-bus.js'
import { BridgeRoutes } from './bridge/bridge-routes.js'
import { BridgeGuard } from './bridge/bridge-guard.js'
import { BridgeServer } from './bridge/bridge-server.js'
import { Handshake } from './bridge/handshake.js'
import { SessionManager } from './session/session-manager.js'
import { McpSettingsStore } from './mcp/mcp-settings-store.js'
import { McpTools } from './mcp/mcp-tools.js'
import { McpServer } from './mcp/mcp-server.js'
import { testConnection } from './vrack-bridge.js'
import { ConnectionsRoutes } from './routes/connections-routes.js'
import { SessionRoutes } from './routes/session-routes.js'
import { McpRoutes } from './routes/mcp-routes.js'
import { AppRoutes } from './routes/app-routes.js'

// Логи — в stderr: stdout остаётся машиночитаемым каналом handshake.
const log = (message) => process.stderr.write('[sidecar] ' + message + '\n')

export class Sidecar {
  constructor() {
    this.options = LaunchOptions.parse()
    this.paths = new AppPaths()
    this.info = AppInfo.fromEnv()
    this.events = new EventBus()
    this.routes = new BridgeRoutes()

    this.store = new ConnectionsStore(this.paths)
    this.sessionManager = new SessionManager(this.store, this.events)
    this.mcpSettings = new McpSettingsStore(this.paths)
    this.mcpServer = new McpServer(
      new McpTools(this.sessionManager),
      this.mcpSettings,
      this.events,
      this.info
    )
    this.bridge = new BridgeServer({
      routes: this.routes,
      events: this.events,
      guard: new BridgeGuard(this.options.token),
      host: this.options.host,
      port: this.options.port,
      info: this.info
    })

    new ConnectionsRoutes({ store: this.store, testConnection }).register(this.routes)
    new SessionRoutes(this.sessionManager).register(this.routes)
    new McpRoutes(this.mcpServer).register(this.routes)
    new AppRoutes({ info: this.info, bridge: this.bridge }).register(this.routes)
  }

  async start() {
    const addr = await this.bridge.start()
    log('bridge ws://' + addr.host + ':' + addr.port + '/bridge · data: ' + this.paths.root)
    if (this.options.handshake) {
      Handshake.publish({ ...addr, token: this.options.token })
    }
    // Включённый в настройках MCP-сервер стартует вместе с приложением.
    if (this.mcpSettings.get().enabled) {
      this.mcpServer.start().catch(() => {
        /* ошибка видна в статусе (страница «MCP сервер») */
      })
    }
    return addr
  }

  async stop() {
    await this.sessionManager.close().catch(() => {})
    await this.mcpServer.stop().catch(() => {})
    await this.bridge.stop().catch(() => {})
  }
}

// Смерть оболочки должна сворачивать sidecar, иначе сирота висит на порту.
// Два независимых сигнала:
//   • stdin — Tauri держит трубу открытой; её закрытие = родитель умер.
//     Следим только если fd 0 действительно труба: при запуске из терминала
//     или из скрипта с &/nohup stdin закрыт сразу, и это не признак смерти.
//   • V2_PPID — родитель умер, но трубу по какой-то причине не закрыл.
function parentIsPipe() {
  try {
    return fstatSync(0).isFIFO()
  } catch {
    return false
  }
}

function watchLifecycle(sidecar) {
  let closing = false
  const shutdown = (reason) => {
    if (closing) return
    closing = true
    log('shutdown: ' + reason)
    sidecar
      .stop()
      .catch((e) => log('stop failed: ' + ((e && e.message) || e)))
      .finally(() => process.exit(0))
  }
  if (parentIsPipe()) {
    process.stdin.resume()
    process.stdin.on('end', () => shutdown('parent closed stdin'))
  }
  const ppid = Number(process.env.V2_PPID)
  if (Number.isInteger(ppid) && ppid > 0 && ppid !== process.ppid) {
    const timer = setInterval(() => {
      try {
        process.kill(ppid, 0)
      } catch {
        shutdown('parent ' + ppid + ' is gone')
      }
    }, 5000)
    if (timer.unref) timer.unref()
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('unhandledRejection', (e) => log('unhandled: ' + ((e && e.message) || e)))
}

async function main() {
  const sidecar = new Sidecar()
  await sidecar.start()
  watchLifecycle(sidecar)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    log('fatal: ' + ((e && e.stack) || e))
    process.exit(1)
  })
}
