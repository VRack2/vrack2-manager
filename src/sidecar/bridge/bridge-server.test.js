// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'
import http from 'node:http'
import { WebSocket } from 'ws'
import { BridgeServer } from './bridge-server.js'
import { BridgeRoutes } from './bridge-routes.js'
import { BridgeGuard } from './bridge-guard.js'
import { EventBus } from './event-bus.js'
import { AppInfo } from '../app-info.js'

let server = null

async function startBridge(token = '') {
  const routes = new BridgeRoutes()
  const events = new EventBus()
  routes.register('test:echo', (a, b) => ({ a, b }))
  routes.register('test:boom', () => {
    throw new Error('handler exploded')
  })
  server = new BridgeServer({
    routes,
    events,
    guard: new BridgeGuard(token),
    port: 0,
    info: new AppInfo('9.9.9', 'darwin')
  })
  const addr = await server.start()
  return { events, port: addr.port }
}

function openSocket(port, { token, origin = 'tauri://localhost', path = '/bridge' } = {}) {
  const query = token ? '?token=' + token : ''
  return new WebSocket(`ws://127.0.0.1:${port}${path}${query}`, { headers: { origin } })
}

function opened(ws) {
  return new Promise((resolve, reject) => {
    ws.once('open', resolve)
    ws.once('error', reject)
    ws.once('unexpected-response', (_req, res) => reject(new Error('http ' + res.statusCode)))
  })
}

function request(ws, method, params = []) {
  return new Promise((resolve) => {
    const id = 'r' + Math.random().toString(36).slice(2)
    const on = (raw) => {
      const frame = JSON.parse(String(raw))
      if (frame.id === id) {
        ws.off('message', on)
        resolve(frame)
      }
    }
    ws.on('message', on)
    ws.send(JSON.stringify({ type: 'request', id, method, params }))
  })
}

function nextFrame(ws) {
  return new Promise((resolve) => ws.once('message', (raw) => resolve(JSON.parse(String(raw)))))
}

// Закрытие сокета приходит на сервере чуть позже, чем событие close у клиента.
async function waitFor(predicate, limit = 2000) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > limit) throw new Error('condition never became true')
    await new Promise((r) => setTimeout(r, 10))
  }
}

function get(path, port) {
  return new Promise((resolve, reject) => {
    http
      .get(`http://127.0.0.1:${port}${path}`, (res) => {
        let body = ''
        res.on('data', (d) => (body += d))
        res.on('end', () => resolve({ status: res.statusCode, body }))
      })
      .on('error', reject)
  })
}

afterEach(async () => {
  if (server) await server.stop()
  server = null
})

describe('BridgeServer', () => {
  it('answers a request with a Result envelope', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port)
    await opened(ws)
    const frame = await request(ws, 'test:echo', ['a', 1])
    expect(frame).toEqual({ id: frame.id, type: 'result', result: { ok: true, data: { a: 'a', b: 1 } } })
    ws.close()
  })

  it('reports handler failures inside the envelope', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port)
    await opened(ws)
    const frame = await request(ws, 'test:boom')
    expect(frame.result).toEqual({ ok: false, error: 'handler exploded' })
    ws.close()
  })

  it('greets the client with the method list and app info', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port)
    const hello = await nextFrame(ws)
    expect(hello.type).toBe('hello')
    expect(hello.payload.methods).toContain('test:echo')
    expect(hello.payload.app).toEqual({ version: '9.9.9', platform: 'darwin' })
    ws.close()
  })

  it('pushes bus events to the connected client', async () => {
    const { events, port } = await startBridge()
    const ws = openSocket(port)
    await nextFrame(ws) // hello
    const pending = nextFrame(ws)
    events.send('session:event', { event: 'status', payload: { status: 'connected' } })
    expect(await pending).toEqual({
      type: 'event',
      channel: 'session:event',
      payload: { event: 'status', payload: { status: 'connected' } }
    })
    ws.close()
  })

  it('stops delivering events once the socket is closed', async () => {
    const { events, port } = await startBridge()
    const ws = openSocket(port)
    await opened(ws)
    ws.close()
    await new Promise((resolve) => ws.once('close', resolve))
    await waitFor(() => events.sinks.size === 0 && server.clients.size === 0)
    events.send('session:event', {})
  })

  it('rejects a wrong token', async () => {
    const { port } = await startBridge('secret')
    const ws = openSocket(port, { token: 'wrong' })
    await expect(opened(ws)).rejects.toThrow('http 401')
  })

  it('rejects a foreign origin', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port, { origin: 'http://evil.example' })
    await expect(opened(ws)).rejects.toThrow('http 401')
  })

  it('answers on the bridge path only', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port, { path: '/other' })
    await expect(opened(ws)).rejects.toThrow('http 404')
  })

  it('serves /health over plain http', async () => {
    const { port } = await startBridge()
    const res = await get('/health', port)
    expect(res.status).toBe(200)
    const body = JSON.parse(res.body)
    expect(body.ok).toBe(true)
    expect(body.app.version).toBe('9.9.9')
  })

  it('answers malformed frames with an error, without dropping the socket', async () => {
    const { port } = await startBridge()
    const ws = openSocket(port)
    await nextFrame(ws) // hello
    const pending = nextFrame(ws)
    ws.send('{not json')
    expect((await pending).type).toBe('error')
    const frame = await request(ws, 'test:echo', ['still', 'alive'])
    expect(frame.result.data).toEqual({ a: 'still', b: 'alive' })
    ws.close()
  })

  it('closes the listening socket on stop', async () => {
    const { port } = await startBridge()
    await server.stop()
    server = null
    await expect(get('/health', port)).rejects.toThrow()
  })
})
