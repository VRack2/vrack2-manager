import http from 'node:http'
import { WebSocketServer } from 'ws'

// Мост renderer ↔ sidecar: один WS на window, запрос/ответ + поток событий.
//
//   renderer → sidecar: { type:'request', id, method, params:[...] }
//   sidecar → renderer: { type:'result',  id, result:{ok,...} }   // конверт Result
//   sidecar → renderer: { type:'event',   channel:'session:event', payload }
//   sidecar → renderer: { type:'hello',   payload:{ methods, app, port } }
//
// Порт ephemeral (0): фактический порт сообщается оболочке строкой Handshake.
// Данные ходят только по WS; HTTP оставляет себе /health для проверки живости.
const PROTOCOL_PATH = '/bridge'
const PING_INTERVAL = 20000
const MAX_EVENT_BUFFER = 8 * 1024 * 1024

export class BridgeServer {
  constructor({ routes, events, guard, host = '127.0.0.1', port = 0, info = null }) {
    this.routes = routes
    this.events = events
    this.guard = guard
    this.host = host
    this.requestedPort = port
    this.info = info
    this.http = null
    this.wss = null
    this.timer = null
    this.clients = new Set()
    this.dropped = 0
  }

  address() {
    const addr = this.http && this.http.address()
    return addr ? { host: addr.address, port: addr.port } : null
  }

  async start() {
    const server = http.createServer((req, res) => this._http(req, res))
    server.on('error', (e) => this._fail(e))
    this.wss = new WebSocketServer({ noServer: true })
    server.on('upgrade', (req, socket, head) => this._upgrade(req, socket, head))
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(this.requestedPort, this.host, resolve)
    })
    this.http = server
    this.timer = setInterval(() => this._heartbeat(), PING_INTERVAL)
    if (this.timer.unref) this.timer.unref()
    return this.address()
  }

  async stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    for (const ws of [...this.clients]) {
      try { ws.close(1001, 'sidecar shutdown') } catch { /* already gone */ }
    }
    this.clients.clear()
    if (this.wss) await new Promise((resolve) => this.wss.close(resolve))
    this.wss = null
    if (this.http) await new Promise((resolve) => this.http.close(resolve))
    this.http = null
  }

  _fail(e) {
    process.stderr.write('bridge: ' + ((e && e.message) || e) + '\n')
  }

  _http(req, res) {
    if (String(req.url || '').split('?')[0] === '/health') {
      // clients > 0 значит webview подключён; dropped — сколько event-кадров
      // пришлось отбросить из-за переполнения буфера сокета.
      const body = JSON.stringify({
        ok: true,
        pid: process.pid,
        clients: this.clients.size,
        droppedEvents: this.dropped,
        app: this.info ? this.info.snapshot() : null
      })
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
      res.end(body)
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'not found' }))
  }

  _upgrade(req, socket, head) {
    let path = '/'
    try {
      path = new URL(req.url, 'http://127.0.0.1').pathname
    } catch {
      /* мимо */
    }
    if (path !== PROTOCOL_PATH) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n')
      socket.destroy()
      return
    }
    const verdict = this.guard.check(req)
    if (!verdict.ok) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n')
      socket.destroy()
      return
    }
    this.wss.handleUpgrade(req, socket, head, (ws) => this._socket(ws))
  }

  _socket(ws) {
    ws.isAlive = true
    ws.on('pong', () => { ws.isAlive = true })
    this.clients.add(ws)
    // Доставка событий — подписка на шину; при закрытии сокета отписываемся.
    const detach = this.events.attach((channel, payload) =>
      this._send(ws, { type: 'event', channel, payload }, true)
    )
    ws.on('close', () => {
      this.clients.delete(ws)
      detach()
    })
    ws.on('error', () => {
      this.clients.delete(ws)
      detach()
    })
    this._send(ws, {
      type: 'hello',
      payload: {
        methods: this.routes.names(),
        app: this.info ? this.info.snapshot() : null,
        port: this.address() ? this.address().port : null
      }
    })
    ws.on('message', (raw) => {
      void this._message(ws, raw)
    })
  }

  async _message(ws, raw) {
    let msg = null
    try {
      msg = JSON.parse(String(raw))
    } catch {
      this._send(ws, { type: 'error', error: 'Некорректный JSON' })
      return
    }
    if (!msg || typeof msg !== 'object') return
    if (msg.type === 'ping') {
      this._send(ws, { type: 'pong' })
      return
    }
    if (msg.type !== 'request') return
    const result = await this.routes.call(msg.method, msg.params)
    this._send(ws, { id: msg.id, type: 'result', result })
  }

  // event-кадры при переполнении буфера сокета теряются: свежие метрики
  // важнее очереди старых, иначе UI уедет в бесконечную задержку.
  _send(ws, frame, isEvent = false) {
    if (ws.readyState !== 1) return false
    if (isEvent && ws.bufferedAmount > MAX_EVENT_BUFFER) {
      this.dropped++
      return false
    }
    try {
      ws.send(JSON.stringify(frame))
      return true
    } catch {
      return false
    }
  }

  _heartbeat() {
    for (const ws of [...this.clients]) {
      if (ws.isAlive === false) {
        this.clients.delete(ws)
        try { ws.terminate() } catch { /* already gone */ }
        continue
      }
      ws.isAlive = false
      try { ws.ping() } catch { /* already gone */ }
    }
  }
}
