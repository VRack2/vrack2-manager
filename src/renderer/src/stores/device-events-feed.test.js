// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DeviceEventsFeed, MAX_EVENTS } from '../stores/device-events-feed.js'
import { ChannelRegistry } from '../stores/channel-registry.js'

let listeners
function mockSession(handlers = {}) {
  listeners = []
  window.v2 = {
    session: {
      on: (cb) => {
        listeners.push(cb)
        return () => {
          listeners = listeners.filter((l) => l !== cb)
        }
      },
      sync: async () => ({ ok: false }),
      deviceChannels: async () => ({ ok: true, data: { targets: ['terminal'], shares: { v: 1 } } }),
      channelSubscribe: async (service, device, target) => {
        ;(handlers.subscribe || (() => {}))(service, device, target)
        return { ok: true }
      },
      channelUnsubscribe: async (service, device, target) => {
        ;(handlers.unsubscribe || (() => {}))(service, device, target)
        return { ok: true }
      },
    },
  }
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))

describe('DeviceEventsFeed', () => {
  beforeEach(() => mockSession())
  afterEach(() => delete window.v2)

  it('collects only its own device events and shares, newest-capped', () => {
    const feed = new DeviceEventsFeed('svc-a', 'Counter1')
    feed.attach()
    emit('deviceEvent', { service: 'svc-a', device: 'Counter1', target: 'terminal', message: 'a', trace: { x: 1 }, timestamp: 1 })
    emit('deviceEvent', { service: 'svc-a', device: 'Other', target: 'terminal', message: 'b', timestamp: 2 })
    emit('deviceEvent', { service: 'svc-b', device: 'Counter1', target: 'event', message: 'c', timestamp: 3 })
    emit('deviceShares', { service: 'svc-a', device: 'Counter1', data: { value: 3 } })
    feed.detach()

    expect(feed.state.events).toHaveLength(1)
    expect(feed.state.events[0]).toMatchObject({ target: 'terminal', message: 'a', trace: { x: 1 } })
    expect(feed.state.shares).toEqual({ value: 3 })
  })

  it('caps the event buffer at MAX_EVENTS keeping the newest', () => {
    const feed = new DeviceEventsFeed('s', 'd')
    feed.attach()
    for (let i = 0; i < MAX_EVENTS + 10; i++) {
      emit('deviceEvent', { service: 's', device: 'd', target: 'event', message: String(i), timestamp: i })
    }
    feed.detach()
    expect(feed.state.events).toHaveLength(MAX_EVENTS)
    expect(feed.state.events[0].message).toBe('10')
    expect(feed.state.events.at(-1).message).toBe(String(MAX_EVENTS + 9))
  })

  it('pull restores active channels and shares from the main snapshot', async () => {
    const feed = new DeviceEventsFeed('svc-a', 'Counter1')
    await feed.pull()
    expect(feed.state.targets).toEqual(['terminal'])
    expect(feed.state.shares).toEqual({ v: 1 })
    expect(feed.state.ready).toBe(true)
  })

  it('pull adopts inherited channels: chip-off really unsubscribes, no phantom subscribe', async () => {
    const calls = []
    mockSession({
      subscribe: (s, d, t) => calls.push(['sub', s, d, t]),
      unsubscribe: (s, d, t) => calls.push(['unsub', s, d, t]),
    })
    const registry = new ChannelRegistry()
    const feed = new DeviceEventsFeed('s', 'd', registry)
    await feed.pull()
    expect(feed.state.targets).toEqual(['terminal'])
    // Наследованный канал заявлен в реестре без вызова бэка.
    expect(calls).toHaveLength(0)
    await feed.setChannel('terminal', false)
    expect(calls).toEqual([['unsub', 's', 'd', 'terminal']])
    expect(feed.state.targets).toEqual([])
    feed.detach()
  })

  it('setChannel toggles subscriptions and tracks targets locally', async () => {
    const calls = []
    mockSession({
      subscribe: (s, d, t) => calls.push(['sub', s, d, t]),
      unsubscribe: (s, d, t) => calls.push(['unsub', s, d, t]),
    })
    const feed = new DeviceEventsFeed('s', 'd')
    await feed.setChannel('terminal', true)
    await feed.setChannel('terminal', false)
    expect(calls).toEqual([
      ['sub', 's', 'd', 'terminal'],
      ['unsub', 's', 'd', 'terminal'],
    ])
    expect(feed.state.targets).toEqual([])
    feed.detach()
  })

  it('clear empties the list without touching subscriptions', async () => {
    const feed = new DeviceEventsFeed('s', 'd')
    feed.attach()
    await feed.setChannel('render', true)
    emit('deviceEvent', { service: 's', device: 'd', target: 'event', message: 'm', timestamp: 1 })
    feed.clear()
    expect(feed.state.events).toHaveLength(0)
    expect(feed.state.targets).toEqual(['render'])
    feed.detach()
  })

  it('unsubscribing render clears shares', async () => {
    const feed = new DeviceEventsFeed('s', 'd')
    feed.attach()
    await feed.setChannel('render', true)
    emit('deviceShares', { service: 's', device: 'd', data: { a: 1 } })
    await feed.setChannel('render', false)
    expect(feed.state.shares).toBeNull()
    feed.detach()
  })

  it('re-pulls the channel snapshot when channels change elsewhere', async () => {
    const feed = new DeviceEventsFeed('svc-a', 'Counter1')
    feed.attach()
    await feed.setChannel('render', true)
    expect(feed.state.targets).toEqual(['render'])
    emit('channelsChanged', {})
    await new Promise((r) => setTimeout(r, 0))
    expect(feed.state.targets).toEqual(['terminal'])
    feed.detach()
  })

  it('resets everything when the session closes', () => {
    const feed = new DeviceEventsFeed('s', 'd')
    feed.attach()
    emit('deviceEvent', { service: 's', device: 'd', target: 'event', message: 'm', timestamp: 1 })
    emit('status', { status: 'closed' })
    expect(feed.state.events).toHaveLength(0)
    expect(feed.state.targets).toEqual([])
    feed.detach()
  })
})
