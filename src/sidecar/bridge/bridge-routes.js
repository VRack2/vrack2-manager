import { Result } from '../session/result.js'

// Реестр методов моста — замена `ipcMain.handle` из Electron.
// Имена и порядок аргументов сохранены один в один (renderer вызывает те же
// 'session:command', 'connections:add', ...), поэтому renderer не менялся.
export class BridgeRoutes {
  constructor() {
    this.handlers = new Map()
  }

  register(name, handler) {
    this.handlers.set(name, handler)
    return this
  }

  names() {
    return [...this.handlers.keys()]
  }

  has(name) {
    return this.handlers.has(name)
  }

  // вызов(...params) → конверт Result: { ok, data } | { ok:false, error }.
  async call(name, params = []) {
    const handler = this.handlers.get(name)
    if (!handler) return Result.fail('Метод моста не известен: ' + name)
    try {
      const out = await handler(...(Array.isArray(params) ? params : []))
      return out && typeof out === 'object' && 'ok' in out ? out : Result.ok(out)
    } catch (e) {
      return Result.err(e)
    }
  }
}
