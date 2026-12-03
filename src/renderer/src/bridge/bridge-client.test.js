import { describe, it, expect } from 'vitest'
import { BridgeClient } from './bridge-client.js'
import { BridgeEndpoint } from './bridge-endpoint.js'

// Фейковый WebSocket: events как в браузере (onopen/onmessage/...), плюс
// ручной open()/receive()/close() — так проверяются очередь, reconnected и
// конверты ошибок без реального сокета.
class FakeSocket {
  constructor(url) {
    this.url = url
    this.frames = []
    this.readyState = 0
  }

  send(raw) {
    this.frames.push(JSON.parse(String(raw)))
  }

  open() {
    this.readyState = 1
    this.onopen && this.onopen()
  }

  receive(frame) {
    this.onmessage && this.onmessage({ data: JSON.stringify(frame) })
  }

  fail() {
    this.readyState = 3
    this.onerror && this.onerror(new Error('boom'))
    this.onclose && this.onclose()
  }

  close() {
    this.readyState = 3
    this.onclose && this.onclose()
  }
}

const stubEndpoint = (overrides = {}) => ({
  available: true,
  injected: true,
  connectUrl: 'ws://127.0.0.1:1/bridge?token=tok',
  platform: 'darwin',
  version: '0.1.0',
  ...overrides
})

function harness(options = {}, endpoint = stubEndpoint()) {
  const sockets = []
  const client = new BridgeClient(endpoint, {
    factory: (url) => (sockets.push(new FakeSocket(url)), sockets[sockets.length - 1]),
    backoff: 1,
    ...options
  })
  return { client, sockets, last: () => sockets[sockets.length - 1] }
}

const tick = () => new Promise((r) => setTimeout(r, 5))

describe('BridgeClient', () => {
  it('dials the endpoint with the launch token', () => {
    const { client, last } = harness()
    client.connect()
    expect(last().url).toBe('ws://127.0.0.1:1/bridge?token=tok')
  })

  it('queues requests made before the socket is open and flushes them on open', async () => {
    const { client, last } = harness()
    client.connect()
    const pending = client.request('connections:list')
    expect(last().frames).toEqual([])
    last().open()
    last().receive({ id: 1, type: 'result', result: { ok: true, data: [{ id: 'a' }] } })
    expect(await pending).toEqual({ ok: true, data: [{ id: 'a' }] })
    expect(last().frames[0]).toEqual({ type: 'request', id: 1, method: 'connections:list', params: [] })
  })

  it('matches responses by id', async () => {
    const { client, last } = harness()
    client.connect()
    last().open()
    const one = client.request('session:open', ['c1'])
    const two = client.request('session:sync')
    const frames = last().frames
    last().receive({ id: frames[1].id, type: 'result', result: { ok: true, data: 'second' } })
    last().receive({ id: frames[0].id, type: 'result', result: { ok: true, data: 'first' } })
    expect(await one).toEqual({ ok: true, data: 'first' })
    expect(await two).toEqual({ ok: true, data: 'second' })
  })

  it('resolves with an error envelope when the socket dies (never rejects)', async () => {
    const { client, last } = harness()
    client.connect()
    last().open()
    const pending = client.request('session:command', ['systemInfo'])
    last().fail()
    expect(await pending).toEqual({ ok: false, error: 'связь с sidecar потеряна' })
  })

  it('resolves with an error envelope on timeout', async () => {
    const { client, last } = harness({ timeout: 5 })
    client.connect()
    last().open()
    expect(await client.request('mcp:status')).toEqual({
      ok: false,
      error: 'Мост не отвечает: mcp:status (5ms)'
    })
  })

  it('routes events to channel subscribers and stops after unsubscribe', () => {
    const { client } = harness()
    const seen = []
    const off = client.on('session:event', (msg) => seen.push(msg))
    client.on('mcp:event', () => seen.push('mcp'))
    client._message({ data: JSON.stringify({ type: 'event', channel: 'session:event', payload: { event: 'status' } }) })
    off()
    client._message({ data: JSON.stringify({ type: 'event', channel: 'session:event', payload: { event: 'ignored' } }) })
    expect(seen).toEqual([{ event: 'status' }])
  })

  it('one broken subscriber must not break delivery to the others', () => {
    const { client } = harness()
    const seen = []
    client.on('session:event', () => {
      throw new Error('subscriber exploded')
    })
    client.on('session:event', (msg) => seen.push(msg))
    client._message({ data: JSON.stringify({ type: 'event', channel: 'session:event', payload: { event: 'ok' } }) })
    expect(seen).toEqual([{ event: 'ok' }])
  })

  it('reports the live state and reconnects after a drop', async () => {
    const { client, last, sockets } = harness()
    const states = []
    client.onState((up) => states.push(up))
    client.connect()
    expect(states).toEqual([])
    last().open()
    expect(states).toEqual([true])
    last().fail()
    expect(states).toEqual([true, false])
    await tick()
    expect(sockets).toHaveLength(2)
    expect(last().url).toBe('ws://127.0.0.1:1/bridge?token=tok')
  })

  it('does not dial when the endpoint is not available', () => {
    const { client, sockets } = harness({}, stubEndpoint({ available: false, connectUrl: '' }))
    client.connect()
    expect(sockets).toHaveLength(0)
    expect(client.up).toBe(false)
  })

  it('stops reconnecting after close()', async () => {
    const { client, last, sockets } = harness()
    client.connect()
    last().open()
    client.close()
    last().readyState = 3
    last().onclose && last().onclose()
    await tick()
    expect(sockets).toHaveLength(1)
  })

  it('ignores garbage frames and remembers the hello payload', () => {
    const { client, last } = harness()
    client.connect()
    last().open()
    expect(() => last().onmessage({ data: 'not json' })).not.toThrow()
    last().receive({ type: 'hello', payload: { methods: ['app:info'] } })
    expect(client.hello).toEqual({ methods: ['app:info'] })
  })
})

describe('BridgeEndpoint', () => {
  it('uses the endpoint injected by the shell and marks it as trusted', () => {
    window.__V2_BRIDGE__ = { url: 'ws://127.0.0.1:5/bridge', token: 't', platform: 'darwin', version: '1.2.3' }
    const endpoint = BridgeEndpoint.resolve(false)
    expect(endpoint.available).toBe(true)
    expect(endpoint.injected).toBe(true)
    expect(endpoint.connectUrl).toBe('ws://127.0.0.1:5/bridge?token=t')
    expect(endpoint.platform).toBe('darwin')
    delete window.__V2_BRIDGE__
  })

  it('treats port 0 as “sidecar never started”', () => {
    window.__V2_BRIDGE__ = { url: 'ws://127.0.0.1:0/bridge', token: 't' }
    expect(BridgeEndpoint.resolve(false).available).toBe(false)
    delete window.__V2_BRIDGE__
  })

  it('takes ?bridge= over the dev default', () => {
    const endpoint = BridgeEndpoint.resolve(true, '?bridge=ws://127.0.0.1:9999/bridge&bridgeToken=abc')
    expect(endpoint.connectUrl).toBe('ws://127.0.0.1:9999/bridge?token=abc')
    expect(endpoint.injected).toBe(false)
  })

  it('leaves the token off the url when there is none', () => {
    const endpoint = BridgeEndpoint.resolve(true, '?bridge=ws://127.0.0.1:9999/bridge')
    expect(endpoint.connectUrl).toBe('ws://127.0.0.1:9999/bridge')
  })

  it('falls back to the dev sidecar only in dev builds', () => {
    expect(BridgeEndpoint.resolve(true).available).toBe(true)
    expect(BridgeEndpoint.resolve(false).available).toBe(false)
  })
})
