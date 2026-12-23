// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest'
import { DashboardShares } from '../stores/dashboard-shares.js'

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

describe('DashboardShares', () => {
  afterEach(() => delete window.v2)

  it('join subscribes the render channel once per device id', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
    await shares.join(['Counter1', 'Counter1', 'Interval1'])
    expect(calls).toEqual([
      ['subscribe', 'svc', 'Counter1', 'render'],
      ['subscribe', 'svc', 'Interval1', 'render'],
    ])
  })

  it('reads live values by dot-path, numbers index arrays', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
    shares.attach()
    emit('deviceShares', { service: 'svc', device: 'Weather1', data: { temp: 21, conn: { online: true }, tracks: [{ title: 'a' }] } })
    expect(shares.value('Weather1', 'temp')).toBe(21)
    expect(shares.value('Weather1', 'conn.online')).toBe(true)
    expect(shares.value('Weather1', 'tracks.0.title')).toBe('a')
    shares.detach()
  })

  it('a missing share path is null, not an error; falsy values stay falsy', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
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
    const shares = new DashboardShares('svc')
    shares.attach()
    emit('deviceShares', { service: 'other', device: 'W', data: { temp: 1 } })
    expect(shares.value('W', 'temp')).toBeNull()
    shares.detach()
  })

  it('leave unsubscribes and drops the device shares', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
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
    const shares = new DashboardShares('svc')
    await shares.join(['Counter1'])
    await shares.join(['Counter1'])
    expect(calls).toHaveLength(2)
  })

  it('dispose unsubscribes everything and clears shares', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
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
    expect(shares.value('A', 'v')).toBeNull()
    expect(shares.state.shares).toEqual({})
    // после dispose подписчик отцеплен — толчки больше не доставляются
    emit('deviceShares', { service: 'svc', device: 'A', data: { v: 2 } })
    expect(shares.value('A', 'v')).toBeNull()
  })

  it('a dead session clears the mirrored shares', async () => {
    mockSession()
    const shares = new DashboardShares('svc')
    shares.attach()
    emit('deviceShares', { service: 'svc', device: 'A', data: { v: 1 } })
    emit('status', { status: 'closed' })
    expect(shares.value('A', 'v')).toBeNull()
    shares.detach()
  })
})