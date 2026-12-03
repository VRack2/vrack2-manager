// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

vi.mock('vrack2-remote', () => ({
  VRackRemoteWeb: class {
    constructor(address, secret, priv) {
      this.address = address
      this.secret = secret
      this.priv = priv
      this.level = 1
      this.clientId = 42
      this.connected = false
      this._on = {}
    }
    on(ev, cb) {
      this._on[ev] = cb
    }
    async connect() {
      this.connected = true
    }
    async apiKeyAuth() {}
    async command(cmd) {
      return cmd === 'systemInfo' ? { os: { platform: 'linux' }, node: { version: 'v20.0.0' } } : {}
    }
    disconnect() {
      this.connected = false
    }
  }
}))

import { SessionManager } from './session-manager.js'

function storeWith(id) {
  return {
    get: (x) => (x === id ? { id, name: 'A', address: 'ws://a', secret: 's', private: '' } : null)
  }
}

// Шина событий — единственный канал push'а в renderer: мост подписывается на
// 'session:event', поэтому тесты проверяют и имя канала, и полезную нагрузку.
function eventSpy() {
  const sent = []
  return { sent, send: (channel, payload) => sent.push({ channel, payload }) }
}

describe('SessionManager', () => {
  it('opens a session and returns a connected snapshot', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    const res = await mgr.open('c1')
    expect(res.ok).toBe(true)
    expect(res.data.status).toBe('connected')
    expect(res.data.level).toBe(1)
    expect(res.data.systemInfo.os.platform).toBe('linux')
  })

  it('fails when the connection is unknown', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    const res = await mgr.open('nope')
    expect(res.ok).toBe(false)
    expect(res.error).toContain('не найдено')
  })

  it('keeps a single active session (open replaces the previous)', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    await mgr.open('c1')
    const first = mgr.current
    await mgr.open('c1')
    expect(mgr.current).not.toBe(first)
  })

  it('close clears the active session', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    await mgr.open('c1')
    await mgr.close()
    expect(mgr.current).toBeNull()
  })

  it('command routes to the active session', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    await mgr.open('c1')
    const res = await mgr.command('apiKeyList', {})
    expect(res.ok).toBe(true)
    expect(res.data).toEqual({})
  })

  it('command fails when there is no active session', async () => {
    const mgr = new SessionManager(storeWith('c1'), eventSpy())
    const res = await mgr.command('apiKeyList', {})
    expect(res.ok).toBe(false)
  })

  it('pushes status changes to the bridge channel session:event', async () => {
    const events = eventSpy()
    const mgr = new SessionManager(storeWith('c1'), events)
    await mgr.open('c1')
    const statuses = events.sent
      .filter((m) => m.channel === 'session:event' && m.payload.event === 'status')
      .map((m) => m.payload.payload.status)
    expect(statuses).toEqual(['connecting', 'connected'])
  })
})
