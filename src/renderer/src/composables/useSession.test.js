import { describe, it, expect, vi, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { useSession } from './useSession.js'
import { makeFakeV2 } from '../../../../test/fake-v2.js'

function makeHarness(id) {
  return defineComponent({
    setup() {
      const s = useSession(id)
      return () => h('div', s.state.status)
    }
  })
}

describe('useSession', () => {
  afterEach(() => {
    delete window.v2
  })

  it('opens the session and mirrors the snapshot', async () => {
    const fake = makeFakeV2({
      session: {
        snapshot: { id: 'c1', status: 'connected', level: 1, clientId: 7, systemInfo: null, error: null }
      }
    })
    window.v2 = fake.v2
    const w = mount(makeHarness('c1'))
    await flushPromises()
    expect(fake.calls).toContain('session.open')
    expect(w.text()).toBe('connected')
  })

  it('skips open when the session is already active for this connection', async () => {
    const fake = makeFakeV2({
      session: {
        sync: async () => ({ ok: true, data: { id: 'c1', status: 'connected', level: 1 } })
      }
    })
    window.v2 = fake.v2
    const w = mount(makeHarness('c1'))
    await flushPromises()
    expect(fake.calls).toContain('session.sync')
    expect(fake.calls).not.toContain('session.open')
    expect(w.text()).toBe('connected')
  })

  it('opens when sync reports another/stale session', async () => {
    const fake = makeFakeV2({
      session: {
        sync: async () => ({ ok: true, data: { id: 'other', status: 'connected' } }),
        snapshot: { id: 'c1', status: 'connected' }
      }
    })
    window.v2 = fake.v2
    mount(makeHarness('c1'))
    await flushPromises()
    expect(fake.calls).toContain('session.open')
  })

  it('closes the session on unmount', async () => {
    const fake = makeFakeV2({ session: { snapshot: { id: 'c1', status: 'connected' } } })
    window.v2 = fake.v2
    const w = mount(makeHarness('c1'))
    await flushPromises()
    w.unmount()
    expect(fake.calls).toContain('session.close')
  })

  it('reflects a pushed status event', async () => {
    const fake = makeFakeV2({ session: { snapshot: { id: 'c1', status: 'connecting' } } })
    window.v2 = fake.v2
    const w = mount(makeHarness('c1'))
    await flushPromises()
    expect(w.text()).toBe('connecting')
    fake.v2.session.emit('status', { id: 'c1', status: 'connected', level: 3 })
    await flushPromises()
    expect(w.text()).toBe('connected')
  })
})