import { Result } from '../session/result.js'

// mcp:* — встроенный MCP-сервер: статус, старт/стоп, настройки, журнал.
export class McpRoutes {
  constructor(mcpServer) {
    this.mcp = mcpServer
  }

  register(routes) {
    routes.register('mcp:status', () => Result.ok(this.mcp.status()))
    routes.register('mcp:settings', () => Result.ok(this.mcp.settings()))
    routes.register('mcp:start', () => Result.run(() => this.mcp.start()))
    routes.register('mcp:stop', () => Result.run(() => this.mcp.stop()))
    routes.register('mcp:save-settings', (next) => Result.run(() => this.mcp.saveSettings(next)))
    routes.register('mcp:log', () => Result.ok(this.mcp.log()))
    routes.register('mcp:log-clear', () => this.mcp.clearLog())
  }
}
