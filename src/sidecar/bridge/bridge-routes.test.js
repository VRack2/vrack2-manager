// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { BridgeRoutes } from './bridge-routes.js'

describe('BridgeRoutes', () => {
  it('passes positional params and wraps a raw return value into Result', async () => {
    const routes = new BridgeRoutes()
    let seen = null
    routes.register('session:command', (cmd, payload) => {
      seen = [cmd, payload]
      return { echo: cmd }
    })
    const res = await routes.call('session:command', ['systemInfo', { a: 1 }])
    expect(seen).toEqual(['systemInfo', { a: 1 }])
    expect(res).toEqual({ ok: true, data: { echo: 'systemInfo' } })
  })

  it('passes through an envelope the handler already built', async () => {
    const routes = new BridgeRoutes()
    routes.register('session:sync', () => ({ ok: false, error: 'Нет активной сессии' }))
    expect(await routes.call('session:sync')).toEqual({ ok: false, error: 'Нет активной сессии' })
  })

  it('turns handler exceptions into a Result error, keeping the vrack2 code', async () => {
    const routes = new BridgeRoutes()
    routes.register('boom', () => {
      const e = new Error('SERVICE_CAPTURE_PORT_TIMEOUT')
      e.errorId = 'SERVICE_CAPTURE_PORT_TIMEOUT'
      throw e
    })
    const res = await routes.call('boom')
    expect(res.ok).toBe(false)
    expect(res.error).toBe('SERVICE_CAPTURE_PORT_TIMEOUT')
    expect(res.code).toBe('SERVICE_CAPTURE_PORT_TIMEOUT')
  })

  it('reports an unknown method instead of throwing', async () => {
    const routes = new BridgeRoutes()
    const res = await routes.call('connections:nope')
    expect(res.ok).toBe(false)
    expect(res.error).toContain('connections:nope')
  })

  it('awaits async handlers', async () => {
    const routes = new BridgeRoutes()
    routes.register('mcp:start', async () => {
      await new Promise((r) => setTimeout(r, 1))
      return { running: true }
    })
    expect(await routes.call('mcp:start')).toEqual({ ok: true, data: { running: true } })
  })

  it('lists registered method names', () => {
    const routes = new BridgeRoutes()
    routes.register('a', () => null).register('b', () => null)
    expect(routes.names()).toEqual(['a', 'b'])
    expect(routes.has('a')).toBe(true)
  })
})
