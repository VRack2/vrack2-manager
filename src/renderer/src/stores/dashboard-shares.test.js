// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest'
import { DashboardShares } from '../stores/dashboard-shares.js'
import { ChannelRegistry } from '../stores/channel-registry.js'

let listeners
let calls

function mockSession({ subscribe = () => ({ ok: true }), unsubscribe = () => ({ ok: true }) } = {}) {
  listeners = []
  calls = []
  window.v2 = {
    session: {
      on: (cb) => {
        listeners.push(cb)
        return () => {
          listeners = listeners.filter((l) => l !== cb)
        }
      },
      channelSubscribe: async (service, device, target) => {
        calls.push(['subscribe', service, device, target])
        return subscribe(service, device, target)
      },
      channelUnsubscribe: async (service, device, target) => {
        calls.push(['unsubscribe', service, device, target])
        return unsubscribe(service, device, target)
      },
    },
  }
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))

// Свой реестр на тест: реестр общий (singleton) в проде, здесь — изоляция.
const newShares = (service = 'svc') => new DashboardShares(service, new ChannelRegistry())

describe('DashboardShares', () => {
  afterEach(() => delete window.v2)

  it('join subscribes the render channel once per device id', async () => {
    mockSession()
    const shares = newShares()
    await shares.join(['Counter1', 'Counter1', 'Interval1'])
    expect(calls).toEqual([
      ['subscribe', 'svc', 'Counter1', 'render'],
      ['subscribe', 'svc', 'Interval1', 'render'],
    ])
  })

  it('reads live values by dot-path, numbers index arrays', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    emit('deviceShares', { service: 'svc', device: 'Weather1', data: { temp: 21, conn: { online: true }, tracks: [{ title: 'a' }] } })
    expect(shares.value('Weather1', 'temp')).toBe(21)
    expect(shares.value('Weather1', 'conn.online')).toBe(true)
    expect(shares.value('Weather1', 'tracks.0.title')).toBe('a')
    shares.detach()
  })

  it('a missing share path is null, not an error; falsy values stay falsy', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    emit('deviceShares', { service: 'svc', device: 'W', data: { zero: 0, off: false } })
    expect(shares.value('W', 'missing')).toBeNull()
    expect(shares.value('W', 'missing.deep')).toBeNull()
    expect(shares.value('W', 'zero')).toBe(0)
    expect(shares.value('W', 'off')).toBe(false)
    expect(shares.value('Unknown', 'zero')).toBeNull()
    shares.detach()
  })

  it('ignores shares of other services', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    emit('deviceShares', { service: 'other', device: 'W', data: { temp: 1 } })
    expect(shares.value('W', 'temp')).toBeNull()
    shares.detach()
  })

  it('leave unsubscribes and drops the device shares', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    await shares.join(['Counter1'])
    emit('deviceShares', { service: 'svc', device: 'Counter1', data: { v: 1 } })
    await shares.leave('Counter1')
    expect(calls).toEqual([
      ['subscribe', 'svc', 'Counter1', 'render'],
      ['unsubscribe', 'svc', 'Counter1', 'render'],
    ])
    expect(shares.value('Counter1', 'v')).toBeNull()
  })

  it('a failed subscribe is not remembered as joined', async () => {
    mockSession({ subscribe: () => ({ ok: false, error: 'Канал недоступен' }) })
    const shares = newShares()
    await shares.join(['Counter1'])
    await shares.join(['Counter1'])
    expect(calls).toHaveLength(2)
  })

  it('dispose releases everything; the shared mirror keeps living on', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    await shares.join(['A', 'B'])
    emit('deviceShares', { service: 'svc', device: 'A', data: { v: 1 } })
    await shares.dispose()
    expect(calls).toEqual([
      ['subscribe', 'svc', 'A', 'render'],
      ['subscribe', 'svc', 'B', 'render'],
      ['unsubscribe', 'svc', 'A', 'render'],
      ['unsubscribe', 'svc', 'B', 'render'],
    ])
    // Реестр — общий: снятые каналы чистят зеркало, но поток push-ов жив.
    expect(shares.registry.state.shares).toEqual({})
    emit('deviceShares', { service: 'svc', device: 'A', data: { v: 2 } })
    expect(shares.value('A', 'v')).toBe(2)
  })

  it('another holder of the same channel survives this consumer leaving', async () => {
    mockSession()
    const registry = new ChannelRegistry()
    const dashboard = new DashboardShares('svc', registry)
    const feed = new DashboardShares('svc', registry) // второй потребитель того же ключа
    await dashboard.join(['Counter1'])
    await feed.join(['Counter1'])
    expect(calls).toEqual([['subscribe', 'svc', 'Counter1', 'render']])
    await dashboard.dispose()
    // Реальный unsubscribe только после последнего держателя.
    expect(calls).toEqual([['subscribe', 'svc', 'Counter1', 'render']])
    await feed.leave('Counter1')
    expect(calls).toEqual([
      ['subscribe', 'svc', 'Counter1', 'render'],
      ['unsubscribe', 'svc', 'Counter1', 'render'],
    ])
  })

  it('a dead session clears the mirrored shares', async () => {
    mockSession()
    const shares = newShares()
    shares.attach()
    emit('deviceShares', { service: 'svc', device: 'A', data: { v: 1 } })
    emit('status', { status: 'closed' })
    expect(shares.value('A', 'v')).toBeNull()
    shares.detach()
  })
})