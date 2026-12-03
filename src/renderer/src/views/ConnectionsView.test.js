import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import ConnectionsView from './ConnectionsView.vue'
import { makeFakeV2 } from '../../../../test/fake-v2.js'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'connections', component: { template: '<div/>' } },
      { path: '/session/:id', name: 'session', component: { template: '<div/>' } }
    ]
  })
}

function mountView(fake) {
  window.v2 = fake.v2
  const router = makeRouter()
  const w = mount(ConnectionsView, { global: { plugins: [router] } })
  w.router = router
  return w
}

async function clickOpen(w) {
  const btn = w.findAll('button').find((b) => b.text().includes('Запуск'))
  await btn.trigger('click')
  await flushPromises()
}

describe('ConnectionsView', () => {
  it('connects first and only then navigates to the session', async () => {
    const fake = makeFakeV2({
      connections: [{ id: 'c1', name: 'Local', address: 'ws://x' }],
      session: { snapshot: { id: 'c1', status: 'connected' } }
    })
    const w = mountView(fake)
    await flushPromises()
    await clickOpen(w)
    expect(fake.calls).toContain('session.open')
    expect(w.router.currentRoute.value.name).toBe('session')
    delete window.v2
  })

  it('stays on the connections screen and shows the error when connection fails', async () => {
    const fake = makeFakeV2({
      connections: [{ id: 'c1', name: 'Local', address: 'ws://x' }],
      session: { open: async () => ({ ok: false, error: 'ECONNREFUSED' }) }
    })
    const w = mountView(fake)
    await flushPromises()
    await clickOpen(w)
    expect(w.router.currentRoute.value.name).toBe('connections')
    expect(w.find('.connections-view__error').text()).toBe('ECONNREFUSED')
    delete window.v2
  })
})
