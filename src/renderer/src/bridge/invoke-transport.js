// Транспорт renderer → Rust: вместо WebSocket-моста штатный Tauri IPC
// (`core.invoke`) и события (`event.listen`). Контракт тот же, что у
// BridgeClient: `request(method, params)` никогда не реджектится на бизнес-
// ошибках и всегда отдаёт конверт Result, `on(channel, cb)` возвращает
// синхронную отписку.
//
// Неизвестные методы (например, в browser-режиме со сайдкером) уходят на
// WS-клиент — транспорт выбирается по методу, а не по TRANSPORT-флагу.
// Позиционные аргументы моста → именованные аргументы команды Tauri.
// Единственный список методов Rust-транспорта: ключи совпадают с реестром
// `generate_handler!` в src-tauri/src/app.rs (drift ловит тест).
const ARGS = {
  'app:info': [],
  'connections:list': [],
  'connections:add': ['conn'],
  'connections:update': ['conn'],
  'connections:remove': ['id'],
  'connections:test': ['conn'],
  'connections:export-to': ['file'],
  'connections:import-from': ['file'],
  'connections:export-data': [],
  'connections:import-data': ['text'],
  'session:open': ['id'],
  'session:sync': [],
  'session:close': [],
  'session:command': ['cmd', 'payload'],
  'session:channel-subscribe': ['service', 'device', 'target'],
  'session:channel-unsubscribe': ['service', 'device', 'target'],
  'session:device-channels': ['service', 'device'],
  'session:channels': [],
  'mcp:status': [],
  'mcp:settings': [],
  'mcp:start': [],
  'mcp:stop': [],
  'mcp:save-settings': ['next'],
  'mcp:log': [],
  'mcp:log-clear': []
}

export const RUST_METHODS = Object.keys(ARGS)

// Как в BridgeClient: запрос не висит вечно — invoke не реджектится, а
// resolves в конверт ошибки (Rust-сторона ограничена CONNECT/ответом 30 с,
// эта гонка — последний рубеж для зависших IPC).
const REQUEST_TIMEOUT = 30000
const TIMED_OUT = Symbol('timed-out')

// События, которые отдаёт Rust; в browser-режиме (нет invoke) и для
// неизвестных каналов подписка уходит WS-клиенту.
const RUST_EVENTS = ['session:event', 'mcp:event']

export class InvokeTransport {
  constructor(tauri, fallback = null) {
    this.invoke = tauri && tauri.core ? tauri.core.invoke : null
    this.tauriListen = tauri && tauri.event ? tauri.event.listen : null
    this.fallback = fallback
    this.own = new Set(RUST_METHODS)
    this.listeners = new Map()
  }

  get available() {
    return !!this.invoke
  }

  handles(method) {
    return this.available && this.own.has(method)
  }

  async request(method, params = []) {
    if (!this.handles(method)) {
      if (this.fallback) return this.fallback.request(method, params)
      return { ok: false, error: `Метод моста не известен: ${method}` }
    }
    const names = ARGS[method]
    const args = {}
    names.forEach((name, index) => {
      args[name] = params[index]
    })
    let timer = null
    try {
      const reply = await Promise.race([
        this.invoke(method.replace(/[:\-]/g, '_'), args),
        new Promise((resolve) => {
          timer = setTimeout(() => resolve(TIMED_OUT), REQUEST_TIMEOUT)
        })
      ])
      if (reply === TIMED_OUT) {
        return { ok: false, error: `Мост не отвечает: ${method} (${REQUEST_TIMEOUT}ms)` }
      }
      return reply === undefined || reply === null
        ? { ok: false, error: 'rust вернул пустой ответ' }
        : reply
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) }
    } finally {
      clearTimeout(timer)
    }
  }

  on(channel, cb) {
    if (this.fallback && (!this.available || !RUST_EVENTS.includes(channel))) {
      return this.fallback.on(channel, cb)
    }
    const set = this.listeners.get(channel) || new Set()
    this.listeners.set(channel, set)
    set.add(cb)

    let unlisten = null
    let disposed = false
    if (this.tauriListen) {
      this.tauriListen(channel, (event) => {
        for (const listener of [...set]) {
          try {
            listener(event && event.payload !== undefined ? event.payload : event)
          } catch {
            /* подписчик не должен ронять доставку остальным */
          }
        }
      })
        .then((stop) => {
          unlisten = stop
          if (disposed) stop()
        })
        .catch(() => {
          /* событие недоступно: подписка останется, но толчков не будет */
        })
    }

    return () => {
      set.delete(cb)
      disposed = true
      if (unlisten) unlisten()
    }
  }

  close() {
    for (const set of this.listeners.values()) set.clear()
    if (this.fallback) this.fallback.close()
  }
}
