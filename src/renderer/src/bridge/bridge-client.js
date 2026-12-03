// Транспорт renderer → sidecar: один WebSocket, запросы/ответы по id и
// поток событий по каналам ('session:event', 'mcp:event').
//
// Замена `ipcRenderer.invoke` / `ipcRenderer.on`. Семантика сохранена:
// request() никогда не реджектится на бизнес-ошибках — всегда конверт
// Result ({ok,data} | {ok:false,error}), включая таймауты и обрыв связи.
// Сокет переподключается сам; на время reconnect запросы копятся в очереди.
const REQUEST_TIMEOUT = 30000
const MAX_BACKOFF = 5000

export class BridgeClient {
  constructor(endpoint, { timeout = REQUEST_TIMEOUT, backoff = 400, factory = null } = {}) {
    this.endpoint = endpoint
    this.timeout = timeout
    this.backoff = backoff
    this.factory = factory || ((url) => new WebSocket(url))
    this.seq = 0
    this.pending = new Map()
    this.listeners = new Map()
    this.queue = []
    this.timers = new Map()
    this.socket = null
    this.attempt = 0
    this.closed = false
    this.hello = null
    this.stateCbs = new Set()
  }

  // up === false означает « renderer live без sidecar'а»: UI показывает заглушку.
  onState(cb) {
    this.stateCbs.add(cb)
    return () => this.stateCbs.delete(cb)
  }

  get up() {
    return !!this.socket && this.socket.readyState === 1
  }

  connect() {
    if (this.up) return
    if (this.closed || !this.endpoint.available) {
      this.emitState()
      return
    }
    let socket = null
    try {
      socket = this.factory(this.endpoint.connectUrl)
    } catch {
      this.reconnect()
      return
    }
    this.socket = socket
    socket.onopen = () => this._open()
    socket.onmessage = (event) => this._message(event)
    socket.onclose = () => this._down()
    socket.onerror = () => this._down()
  }

  close() {
    this.closed = true
    this.clearTimers()
    this.rejectAll('мост закрыт')
    if (this.socket) {
      try {
        this.socket.onclose = null
        this.socket.close()
      } catch {
        /* уже закрыт */
      }
    }
    this.socket = null
  }

  request(method, params = []) {
    const id = ++this.seq
    return new Promise((resolve) => {
      this.pending.set(id, resolve)
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          resolve({ ok: false, error: `Мост не отвечает: ${method} (${this.timeout}ms)` })
        }
      }, this.timeout)
      if (timer.unref) timer.unref()
      this.timers.set(id, timer)
      this.send({ type: 'request', id, method, params })
    })
  }

  // Подписка на канал событий; возвращает функцию отписки (как preload).
  on(channel, cb) {
    const set = this.listeners.get(channel) || new Set()
    this.listeners.set(channel, set)
    set.add(cb)
    return () => set.delete(cb)
  }

  send(frame) {
    if (this.up) {
      try {
        this.socket.send(JSON.stringify(frame))
        return
      } catch {
        /* уйдёт в очередь, сокет доживает до onclose */
      }
    }
    this.queue.push(frame)
  }

  _open() {
    this.attempt = 0
    const queued = this.queue
    this.queue = []
    for (const frame of queued) this.send(frame)
    this.emitState()
  }

  _down() {
    if (!this.socket) return
    this.socket = null
    this.rejectAll('связь с sidecar потеряна')
    this.emitState()
    this.reconnect()
  }

  _message(event) {
    let msg = null
    try {
      msg = JSON.parse(String(event.data))
    } catch {
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.type === 'hello') {
      this.hello = msg.payload || null
      return
    }
    if (msg.type === 'event') {
      const set = this.listeners.get(msg.channel)
      if (!set) return
      for (const cb of [...set]) {
        try {
          cb(msg.payload)
        } catch {
          /* подписчик не должен ронять доставку остальным */
        }
      }
      return
    }
    if (msg.type === 'result' && this.pending.has(msg.id)) {
      this._clearTimer(msg.id)
      const resolve = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      resolve(msg.result || { ok: false, error: 'sidecar вернул пустой ответ' })
    }
  }

  reconnect() {
    if (this.closed) return
    const delay = Math.min(MAX_BACKOFF, this.backoff * 2 ** this.attempt)
    this.attempt++
    const timer = setTimeout(() => this.connect(), delay)
    if (timer.unref) timer.unref()
  }

  rejectAll(reason) {
    for (const [, resolve] of this.pending) {
      resolve({ ok: false, error: reason })
    }
    this.pending.clear()
    this.clearTimers()
  }

  _clearTimer(id) {
    const timer = this.timers.get(id)
    if (timer) {
      clearTimeout(timer)
      this.timers.delete(id)
    }
  }

  clearTimers() {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  emitState() {
    for (const cb of [...this.stateCbs]) cb(this.up)
  }
}
