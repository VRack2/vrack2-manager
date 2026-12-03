import { describe, it, expect, vi } from 'vitest'
import { ServicesStore } from './services-store.js'

describe('ServicesStore', () => {
  it('applySnapshot replaces the map and marks ready', () => {
    const s = new ServicesStore()
    s.applySnapshot({ 'a': { id: 'a', run: false } })
    expect(s.state.ready).toBe(true)
    expect(s.get('a')).toEqual({ id: 'a', run: false })
    expect(s.get('zz')).toBeNull()
  })

  it('applyUpdate merges a single service update', () => {
    const s = new ServicesStore()
    s.applySnapshot({ a: { id: 'a', run: false, errors: 0, name: 'Alpha' } })
    s.applyUpdate({ id: 'a', run: true })
    expect(s.get('a')).toEqual({ id: 'a', run: true, errors: 0, name: 'Alpha' })
  })

  it('applyUpdate adds unknown services and ignores malformed data', () => {
    const s = new ServicesStore()
    s.applyUpdate({ id: 'b', run: true })
    expect(s.get('b')).toEqual({ id: 'b', run: true })
    s.applyUpdate(null)
    s.applyUpdate({ run: true })
    expect(Object.keys(s.state.map)).toEqual(['b'])
  })

  it('applyError records the channel failure', () => {
    const s = new ServicesStore()
    s.applyError('boom')
    expect(s.state.error).toBe('boom')
    s.applySnapshot({})
    expect(s.state.error).toBeNull()
  })

  it('pull fetches the current snapshot from main (late subscription)', async () => {
    window.v2 = { session: { on: () => () => {}, sync: async () => ({ ok: true, data: { services: { a: { id: 'a', run: true } } } }) } }
    const s = new ServicesStore()
    await s.pull()
    expect(s.get('a')).toEqual({ id: 'a', run: true })
    expect(s.state.ready).toBe(true)
    delete window.v2
  })

  it('pull without an active session leaves the store untouched', async () => {
    window.v2 = { session: { on: () => () => {}, sync: async () => ({ ok: false, error: 'Нет активной сессии' }) } }
    const s = new ServicesStore()
    await s.pull()
    expect(s.state.ready).toBe(false)
    delete window.v2
  })

  it('attach subscribes to session events and detach unsubscribes', () => {
    const off = vi.fn()
    let handler = null
    window.v2 = { session: { on: (cb) => ((handler = cb), off) } }
    const s = new ServicesStore()
    s.attach()
    handler({ event: 'services', payload: { a: { id: 'a' } } })
    handler({ event: 'service', payload: { id: 'a', run: true } })
    handler({ event: 'serviceError', payload: 'boom' })
    handler({ event: 'status', payload: {} })
    expect(s.get('a')).toEqual({ id: 'a', run: true })
    s.detach()
    expect(off).toHaveBeenCalledTimes(1)
    delete window.v2
  })

  it('reset clears the mirror when the session status closes', () => {
    const off = vi.fn()
    let handler = null
    window.v2 = { session: { on: (cb) => ((handler = cb), off) } }
    const s = new ServicesStore()
    s.attach()
    handler({ event: 'services', payload: { a: { id: 'a', run: true } } })
    expect(s.state.ready).toBe(true)
    handler({ event: 'status', payload: { status: 'closed' } })
    expect(s.state.map).toEqual({})
    expect(s.state.ready).toBe(false)
    s.detach()
    delete window.v2
  })

  it('attach without the bridge is a no-op', () => {
    delete window.v2
    const s = new ServicesStore()
    expect(() => s.attach()).not.toThrow()
    expect(() => s.detach()).not.toThrow()
  })
})
