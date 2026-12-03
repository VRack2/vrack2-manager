// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { ChannelsFeed, MAX_EVENTS } from './channels-feed.js'

let listeners
function mockSession(snapshot = { channels: [{ service: 's', device: 'd', target: 'terminal' }], shares: { s: { d: { v: 1 } } } }) {
  listeners = []
  window.v2 = {
    session: {
      on: (cb) => {
        listeners.push(cb)
        return () => {
          listeners = listeners.filter((l) => l !== cb)
        }
      },
      channels: async () => ({ ok: true, data: snapshot }),
      channelUnsubscribe: async () => ({ ok: true }),
    },
  }
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))

describe('ChannelsFeed (каналы консоли)', () => {
  beforeEach(() => mockSession())
  afterEach(() => delete window.v2)

  it('collects events from all devices/services with their paths', () => {
    const feed = new ChannelsFeed()
    feed.attach()
    emit('deviceEvent', { service: 'svc-a', device: 'C1', target: 'terminal', message: 'a', timestamp: 1 })
    emit('deviceEvent', { service: 'svc-b', device: 'M2', target: 'event', message: 'b', trace: { t: 1 }, timestamp: 2 })
    feed.detach()
    expect(feed.state.events).toHaveLength(2)
    expect(feed.state.events[1]).toMatchObject({ service: 'svc-b', device: 'M2', target: 'event', message: 'b', trace: { t: 1 } })
  })

  it('caps the shared event buffer keeping the newest', () => {
    const feed = new ChannelsFeed()
    feed.attach()
    for (let i = 0; i < MAX_EVENTS + 5; i++) emit('deviceEvent', { service: 's', device: 'd', target: 'event', message: String(i), timestamp: i })
    feed.detach()
    expect(feed.state.events).toHaveLength(MAX_EVENTS)
    expect(feed.state.events[0].message).toBe('5')
  })

  it('merges shares per service/device and removes them on null', () => {
    const feed = new ChannelsFeed()
    feed.attach()
    emit('deviceShares', { service: 's', device: 'd', data: { a: 1 } })
    emit('deviceShares', { service: 's', device: 'e', data: { b: 2 } })
    expect(feed.state.shares.s.d).toEqual({ a: 1 })
    expect(feed.state.shares.s.e).toEqual({ b: 2 })
    emit('deviceShares', { service: 's', device: 'd', data: null })
    expect(feed.state.shares.s.d).toBeUndefined()
    feed.detach()
  })

  it('re-pulls the snapshot on channelsChanged', async () => {
    const feed = new ChannelsFeed()
    feed.attach()
    emit('channelsChanged')
    await new Promise((r) => setTimeout(r))
    expect(feed.state.channels).toEqual([{ service: 's', device: 'd', target: 'terminal' }])
    expect(feed.state.shares).toEqual({ s: { d: { v: 1 } } })
    feed.detach()
  })

  it('unsubscribe delegates to main (list follows the push)', async () => {
    let unsub = null
    window.v2.session.channelUnsubscribe = async (s, d, t) => {
      unsub = [s, d, t]
      return { ok: true }
    }
    const feed = new ChannelsFeed()
    await feed.unsubscribe('s', 'd', 'terminal')
    expect(unsub).toEqual(['s', 'd', 'terminal'])
  })

  it('resets everything when the session closes', () => {
    const feed = new ChannelsFeed()
    feed.attach()
    emit('deviceEvent', { service: 's', device: 'd', target: 'event', message: 'm', timestamp: 1 })
    emit('deviceShares', { service: 's', device: 'd', data: { a: 1 } })
    emit('status', { status: 'closed' })
    expect(feed.state.events).toHaveLength(0)
    expect(feed.state.shares).toEqual({})
    expect(feed.state.channels).toEqual([])
    feed.detach()
  })
})
