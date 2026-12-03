import { beforeEach, describe, expect, it, vi } from 'vitest'

// install-bridge ставит мост на импорте; тесты пересоздают граф модулей
// через vi.resetModules и подставляют нужную среду в window.
describe('installV2Bridge', () => {
  beforeEach(() => {
    vi.resetModules()
    delete window.__V2_BRIDGE_CLIENT__
    delete window.__V2_BRIDGE_WS__
    delete window.__V2_BRIDGE__
    delete window.__TAURI__
    delete window.v2
    delete window.WebSocket
  })

  it('оболочка Tauri: только invoke, WebSocket не поднимается, статус сразу true', async () => {
    window.__V2_BRIDGE__ = { url: '', token: '', platform: 'darwin', version: '9.9.9' }
    const invoke = vi.fn(async (command, args) => ({ ok: true, data: { command, args } }))
    window.__TAURI__ = { core: { invoke }, event: { listen: async () => () => {} } }
    window.WebSocket = function Boom() {
      throw new Error('в оболочке WebSocket не создаётся')
    }

    await import('./install-bridge.js')
    const { bridgeStatus } = await import('./bridge-status.js')

    expect(window.v2.platform).toBe('darwin')
    expect(window.v2.appVersion).toBe('9.9.9')
    expect(window.__V2_BRIDGE_WS__).toBeUndefined()
    expect(bridgeStatus.up).toBe(true)

    await window.v2.connections.list()
    expect(invoke).toHaveBeenCalledWith('connections_list', {})
  })

  it('browser-режим: WS-мост с dev-адресом, старт статуса с false', async () => {
    const sockets = []
    window.WebSocket = function Fake(url) {
      sockets.push(this)
      this.url = url
    }

    await import('./install-bridge.js')
    const { bridgeStatus } = await import('./bridge-status.js')

    expect(window.__V2_BRIDGE_WS__).toBeDefined()
    expect(sockets).toHaveLength(1)
    expect(sockets[0].url).toContain('ws://127.0.0.1:4410/bridge')
    expect(bridgeStatus.up).toBe(false)

    // Толчок из WS доходит до window.v2 через InvokeTransport-fallback.
    const seen = []
    window.v2.mcp.on((msg) => seen.push(msg.event))
    window.__V2_BRIDGE_WS__._message({
      data: JSON.stringify({ type: 'event', channel: 'mcp:event', payload: { event: 'status' } })
    })
    expect(seen).toEqual(['status'])
  })

  it('идемпотентность: повторный вызов возвращает тот же транспорт', async () => {
    window.__TAURI__ = { core: { async invoke() {} }, event: { listen: async () => () => {} } }
    const mod = await import('./install-bridge.js')
    expect(mod.installV2Bridge()).toBe(window.__V2_BRIDGE_CLIENT__)
  })
})
