import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DeviceEventsPanel from './DeviceEventsPanel.vue'

let listeners
function mockSession() {
  listeners = []
  const calls = []
  window.v2 = {
    session: {
      on: (cb) => {
        listeners.push(cb)
        return () => {
          listeners = listeners.filter((l) => l !== cb)
        }
      },
      deviceChannels: async () => ({ ok: true, data: { targets: [], shares: null } }),
      channelSubscribe: async (s, d, t) => {
        calls.push(['sub', t])
        return { ok: true }
      },
      channelUnsubscribe: async (s, d, t) => {
        calls.push(['unsub', t])
        return { ok: true }
      },
    },
  }
  return calls
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))

async function mountPanel() {
  const calls = mockSession()
  const w = mount(DeviceEventsPanel, { props: { sid: 'svc-a', deviceId: 'Counter1' } })
  await flushPromises()
  return { w, calls }
}

describe('DeviceEventsPanel (вкладка «События & Данные»)', () => {
  afterEach(() => delete window.v2)

  it('renders seven channel chips and subscribes/unsubscribes on click', async () => {
    const { w, calls } = await mountPanel()
    const chips = w.findAll('.dev-chips__chip')
    expect(chips).toHaveLength(7)
    await chips[0].trigger('click') // terminal → on
    await flushPromises()
    expect(calls).toEqual([['sub', 'terminal']])
    expect(w.findAll('.dev-chips__chip')[0].classes()).toContain('active')
    await w.findAll('.dev-chips__chip')[0].trigger('click')
    await flushPromises()
    expect(calls[1]).toEqual(['unsub', 'terminal'])
    w.unmount()
  })

  it('shows the data card only while the render channel is active', async () => {
    const { w } = await mountPanel()
    expect(w.find('.dev-data').exists()).toBe(false)
    await w.findAll('.dev-chips__chip')[6].trigger('click') // render
    await flushPromises()
    emit('deviceShares', { service: 'svc-a', device: 'Counter1', data: { value: 3, total: 73 } })
    await flushPromises()
    const data = w.find('.dev-data')
    expect(data.exists()).toBe(true)
    expect(data.text()).toContain('root')
    expect(data.text()).toContain('value')
    expect(data.text()).toContain('73')
    w.unmount()
  })

  it('renders incoming events newest-first with the path header, payload hidden until expanded', async () => {
    const { w } = await mountPanel()
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'terminal', message: 'old', trace: { a: 1 }, timestamp: 1 })
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'alert', message: 'new', trace: { b: 2 }, timestamp: 2 })
    await flushPromises()
    const items = w.findAll('.event-item')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('alert')
    expect(items[0].text()).toContain('new')
    expect(items[0].text()).toContain('services.svc-a.devices.Counter1.alert')
    expect(items[0].find('.event-item__trace').exists()).toBe(false)
    await items[0].find('.event-item__head').trigger('click')
    expect(items[0].find('.event-item__trace').text()).toContain('b')
    w.unmount()
  })

  it('expand-all keeps newly arriving events expanded too', async () => {
    const { w } = await mountPanel()
    const cards = w.find('.events-viewer')
    await cards.findAll('.events-viewer__btn')[3].trigger('click') // plus (expand all)
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'terminal', message: 'later', trace: { z: 9 }, timestamp: 1 })
    await flushPromises()
    const first = w.findAll('.event-item')[0]
    expect(first.find('.event-item__trace').exists()).toBe(true)
    expect(first.find('.event-item__trace').text()).toContain('z')
    w.unmount()
  })

  it('stripe breathes while receiving (default) and goes static on stop', async () => {
    const { w } = await mountPanel()
    const stripe = () => w.find('.events-viewer__stripe')
    // Default: receiving → breathing.
    expect(stripe().classes()).toContain('receiving')
    // Press stop → the whole indicator stops receiving (static dark-green).
    const cards = w.find('.events-viewer')
    await cards.findAll('.events-viewer__btn')[1].trigger('click') // pause
    expect(stripe().classes()).not.toContain('receiving')
    await cards.findAll('.events-viewer__btn')[0].trigger('click') // play
    expect(stripe().classes()).toContain('receiving')
    w.unmount()
  })

  it('pause freezes the shown list, play resumes it, clear empties the buffer', async () => {
    const { w } = await mountPanel()
    const cards = w.find('.events-viewer')
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'event', message: 'first', timestamp: 1 })
    await flushPromises()
    expect(w.findAll('.event-item')).toHaveLength(1)

    await cards.findAll('.events-viewer__btn')[1].trigger('click') // pause
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'event', message: 'second', timestamp: 2 })
    await flushPromises()
    expect(w.findAll('.event-item')).toHaveLength(1)

    await cards.findAll('.events-viewer__btn')[0].trigger('click') // play
    await flushPromises()
    expect(w.findAll('.event-item')).toHaveLength(2)

    await cards.findAll('.events-viewer__btn')[2].trigger('click') // clear
    await flushPromises()
    expect(w.findAll('.event-item')).toHaveLength(0)
    w.unmount()
  })
})
