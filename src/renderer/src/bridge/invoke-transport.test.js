// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { InvokeTransport, RUST_METHODS } from './invoke-transport.js'

function fakeTauri() {
  const invoke = vi.fn(async (command, args) => ({ ok: true, data: { command, args } }))
  const listen = vi.fn(async (channel, handler) => {
    const entry = { channel, handler, stopped: 0 }
    fakes.listens.push(entry)
    return () => {
      entry.stopped += 1
    }
  })
  const fakes = { invoke, listen, listens: [] }
  return { tauri: { core: { invoke }, event: { listen } }, fakes }
}

function fakeFallback() {
  return {
    requests: [],
    events: new Map(),
    request(method, params) {
      this.requests.push({ method, params })
      return Promise.resolve({ ok: true, via: 'ws', method })
    },
    on(channel, cb) {
      const set = this.events.get(channel) || new Set()
      this.events.set(channel, set)
      set.add(cb)
      return () => set.delete(cb)
    },
    emit(channel, payload) {
      for (const cb of this.events.get(channel) || []) cb(payload)
    }
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('InvokeTransport', () => {
  it('отправляет методы Rust через invoke с именованными аргументами', async () => {
    const { tauri, fakes } = fakeTauri()
    const transport = new InvokeTransport(tauri, fakeFallback())

    const reply = await transport.request('connections:add', [{ name: 'A' }])
    expect(fakes.invoke).toHaveBeenCalledWith('connections_add', { conn: { name: 'A' } })
    expect(reply.ok).toBe(true)
    expect(reply.data.command).toBe('connections_add')
  })

  it('раскладывает позиционные аргументы по именам', async () => {
    const { tauri, fakes } = fakeTauri()
    const transport = new InvokeTransport(tauri, fakeFallback())

    await transport.request('session:command', ['systemInfo', { a: 1 }])
    expect(fakes.invoke).toHaveBeenLastCalledWith('session_command', { cmd: 'systemInfo', payload: { a: 1 } })

    await transport.request('session:channel-subscribe', ['svc', 'd1', 'render'])
    expect(fakes.invoke).toHaveBeenLastCalledWith('session_channel_subscribe', {
      service: 'svc',
      device: 'd1',
      target: 'render'
    })

    await transport.request('session:close', [])
    expect(fakes.invoke).toHaveBeenLastCalledWith('session_close', {})
  })

  it('ошибку invoke превращает в конверт, как мост', async () => {
    const invoke = vi.fn(async () => {
      throw new Error('command not found')
    })
    const transport = new InvokeTransport({ core: { invoke }, event: { listen: async () => () => {} } })
    expect(await transport.request('session:sync')).toEqual({
      ok: false,
      error: 'command not found'
    })

    const empty = new InvokeTransport({ core: { async invoke() {} }, event: { listen: async () => () => {} } })
    expect(await empty.request('app:info')).toEqual({ ok: false, error: 'rust вернул пустой ответ' })
  })

  it('MCP-методы идут через invoke, неизвестные — на WS-клиент', async () => {
    const { tauri, fakes } = fakeTauri()
    const fallback = fakeFallback()
    const transport = new InvokeTransport(tauri, fallback)

    expect(await transport.request('mcp:status')).toEqual({
      ok: true,
      data: { command: 'mcp_status', args: {} }
    })
    await transport.request('mcp:save-settings', [{ enabled: true }])
    expect(fakes.invoke).toHaveBeenLastCalledWith('mcp_save_settings', { next: { enabled: true } })
    expect(fallback.requests).toEqual([])

    expect(await transport.request('nope:such')).toEqual({
      ok: true,
      via: 'ws',
      method: 'nope:such'
    })
  })

  it('без Tauri весь трафик остаётся на WS (browser dev)', async () => {
    const fallback = fakeFallback()
    const transport = new InvokeTransport(null, fallback)
    expect(transport.available).toBe(false)

    await transport.request('connections:list', [])
    await transport.request('session:open', ['id'])
    expect(fallback.requests.map((r) => r.method)).toEqual(['connections:list', 'session:open'])

    const seen = []
    const dispose = transport.on('session:event', (payload) => seen.push(payload))
    fallback.emit('session:event', { event: 'status', payload: { status: 'connected' } })
    expect(seen).toEqual([{ event: 'status', payload: { status: 'connected' } }])
    dispose()

    const noTransport = new InvokeTransport(null, null)
    expect(await noTransport.request('session:close')).toEqual({
      ok: false,
      error: 'Метод моста не известен: session:close'
    })
  })

  it('session:event и mcp:event берутся из Tauri, отписка работает', async () => {
    const { tauri, fakes } = fakeTauri()
    const fallback = fakeFallback()
    const transport = new InvokeTransport(tauri, fallback)

    const seen = []
    const dispose = transport.on('session:event', (payload) => seen.push(payload))
    await flush()

    expect(fakes.listens).toHaveLength(1)
    expect(fakes.listens[0].channel).toBe('session:event')
    fakes.listens[0].handler({ payload: { event: 'status', payload: { status: 'connected' } } })
    expect(seen).toEqual([{ event: 'status', payload: { status: 'connected' } }])

    const mcpSeen = []
    const disposeMcp = transport.on('mcp:event', (payload) => mcpSeen.push(payload))
    await flush()

    expect(fakes.listens).toHaveLength(2)
    expect(fakes.listens[1].channel).toBe('mcp:event')
    fakes.listens[1].handler({ payload: { event: 'journal', payload: { id: 1 } } })
    expect(mcpSeen).toEqual([{ event: 'journal', payload: { id: 1 } }])
    expect([...(fallback.events.get('mcp:event') || [])]).toHaveLength(0)

    disposeMcp()
    expect(fakes.listens[1].stopped).toBe(1)

    dispose()
    fakes.listens[0].handler({ payload: { event: 'status' } })
    expect(seen).toHaveLength(1)
    expect(fakes.listens[0].stopped).toBe(1)
  })

  it('отписка до готовности listen всё равно гасит подписку', async () => {
    let release
    const pending = new Promise((resolve) => {
      release = () => resolve(vi.fn())
    })
    const transport = new InvokeTransport({
      core: { async invoke() {} },
      event: { listen: async () => pending }
    })

    const dispose = transport.on('session:event', () => {})
    dispose()
    release()
    const stop = await pending
    await flush()
    expect(stop).toHaveBeenCalled()
  })
})

describe('InvokeTransport timeouts and registry drift', () => {
  it('зависший invoke завершается конвертом «не отвечает», как у BridgeClient', async () => {
    vi.useFakeTimers()
    try {
      const transport = new InvokeTransport({
        core: { invoke: () => new Promise(() => {}) },
        event: { listen: async () => () => {} }
      })
      const pending = transport.request('session:open', ['id'])
      await vi.advanceTimersByTimeAsync(29999)
      expect(await Promise.race([pending, Promise.resolve('still')])).toBe('still')
      await vi.advanceTimersByTimeAsync(1)
      expect(await pending).toEqual({
        ok: false,
        error: 'Мост не отвечает: session:open (30000ms)'
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('таблица методов совпадает с реестром generate_handler! в оболочке', async () => {
    const { readFileSync } = await import('node:fs')
    const appSource = readFileSync(
      new URL('../../../../src-tauri/src/app.rs', import.meta.url),
      'utf8'
    )
    const registered = [...appSource.matchAll(/commands_\w+::(\w+)/g)].map((match) => match[1])
    const bridgeNames = registered.map((fn) => {
      const [domain, ...rest] = fn.split('_')
      return `${domain}:${rest.join('-')}`
    })
    expect([...RUST_METHODS].sort()).toEqual(bridgeNames.sort())
    expect(registered).toHaveLength(new Set(registered).size)
  })
})
