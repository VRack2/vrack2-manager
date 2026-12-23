// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from 'vitest'
import { ChannelRegistry } from './channel-registry.js'

let listeners
let calls

// Бэк-подражание: каналы живут в `live`, render-канал умеет сидить seed'ом.
function mockSession({ seedOnSubscribe = false } = {}) {
  listeners = []
  calls = []
  const live = new Set()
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
        live.add(ChannelRegistry.key(service, device, target))
        // Seed приходит push-ом до возврата Ok — как в бэке.
        if (seedOnSubscribe && target === 'render') {
          emit('deviceShares', { service, device, data: { seeded: true } })
        }
        return { ok: true }
      },
      channelUnsubscribe: async (service, device, target) => {
        calls.push(['unsubscribe', service, device, target])
        live.delete(ChannelRegistry.key(service, device, target))
        return { ok: true }
      },
      deviceChannels: async (service, device) => {
        calls.push(['snapshot', service, device])
        const targets = [...live]
          .filter((k) => k.startsWith(`${service}|${device}|`))
          .map((k) => k.split('|')[2])
        return { ok: true, data: { targets, shares: { fromSnapshot: true } } }
      },
      channels: async () => ({
        ok: true,
        data: {
          channels: [...live].map((k) => {
            const [service, device, target] = k.split('|')
            return { service, device, target }
          }),
        },
      }),
    },
  }
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))
const tick = () => new Promise((r) => setTimeout(r, 0))
const byKind = (kind) => calls.filter((c) => c[0] === kind)

describe('ChannelRegistry (реф-счёт каналов)', () => {
  afterEach(() => delete window.v2)

  it('first acquire subscribes once, middle release is silent, last release unsubscribes once', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    await reg.acquire('s', 'd', 'terminal')
    await reg.acquire('s', 'd', 'terminal')
    expect(byKind('subscribe')).toEqual([['subscribe', 's', 'd', 'terminal']])
    await reg.release('s', 'd', 'terminal')
    expect(byKind('unsubscribe')).toHaveLength(0)
    await reg.release('s', 'd', 'terminal')
    expect(byKind('unsubscribe')).toEqual([['unsubscribe', 's', 'd', 'terminal']])
  })

  it('a second consumer holding the same key keeps the channel alive for the first', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    await reg.acquire('s', 'd', 'render')
    await reg.acquire('s', 'd', 'render')
    // Снятие дашборда не рвёт канал фиду: реальный unsubscribe только после обоих.
    await reg.release('s', 'd', 'render')
    expect(byKind('unsubscribe')).toHaveLength(0)
    await reg.release('s', 'd', 'render')
    expect(byKind('unsubscribe')).toEqual([['unsubscribe', 's', 'd', 'render']])
  })

  it('release without holders still really unsubscribes (defensive)', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    await reg.release('s', 'd', 'terminal')
    expect(byKind('unsubscribe')).toEqual([['unsubscribe', 's', 'd', 'terminal']])
  })

  it('a short-path render acquire fills the mirror from the snapshot', async () => {
    // Бэк коротко отдаёт Ok без seed'а: канал уже открыт кем-то.
    mockSession({ seedOnSubscribe: false })
    const reg = new ChannelRegistry()
    await reg.acquire('s', 'd', 'render')
    expect(reg.sharesFor('s', 'd')).toEqual({ fromSnapshot: true })
    expect(byKind('snapshot')).toEqual([['snapshot', 's', 'd']])
  })

  it('a seeded subscribe fills the mirror from the push, no snapshot needed', async () => {
    mockSession({ seedOnSubscribe: true })
    const reg = new ChannelRegistry()
    reg.attach()
    await reg.acquire('s', 'd', 'render')
    expect(reg.sharesFor('s', 'd')).toEqual({ seeded: true })
    expect(byKind('snapshot')).toHaveLength(0)
  })

  it('forceLeave drops the channel and channelsChanged re-subscribes live holders', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    reg.attach()
    await reg.acquire('s', 'd', 'terminal')
    await reg.acquire('s', 'd', 'terminal')
    await reg.forceLeave('s', 'd', 'terminal')
    expect(byKind('unsubscribe')).toEqual([['unsubscribe', 's', 'd', 'terminal']])
    // Консоль сорвала канал: примирение переподписывает живого держателя.
    emit('channelsChanged')
    await tick()
    expect(byKind('subscribe')).toHaveLength(2)
    expect(byKind('subscribe')[1]).toEqual(['subscribe', 's', 'd', 'terminal'])
  })

  it('a dead session resets refs and the mirror; next acquire subscribes for real', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    reg.attach()
    await reg.acquire('s', 'd', 'render')
    emit('deviceShares', { service: 's', device: 'd', data: { v: 1 } })
    expect(reg.sharesFor('s', 'd')).toEqual({ v: 1 })
    emit('status', { status: 'closed' })
    expect(reg.sharesFor('s', 'd')).toBeNull()
    // Рефы сброшены: после реконнекта канал берётся заново реальным subscribe.
    await reg.acquire('s', 'd', 'render')
    expect(byKind('subscribe')).toHaveLength(2)
  })

  it('adopt claims inherited channels without a backend call; release then really unsubscribes', async () => {
    mockSession()
    const reg = new ChannelRegistry()
    reg.adopt('s', 'd', ['terminal'])
    expect(byKind('subscribe')).toHaveLength(0)
    expect(byKind('unsubscribe')).toHaveLength(0)
    await reg.release('s', 'd', 'terminal')
    expect(byKind('unsubscribe')).toEqual([['unsubscribe', 's', 'd', 'terminal']])
  })
})