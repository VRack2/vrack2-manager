// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { DeviceChannels } from './device-channels.js'

function makeRemote(joinError = null, sharesSeed = undefined) {
  return {
    commands: [],
    channels: new Map(),
    async command(cmd, payload) {
      this.commands.push({ cmd, payload })
      if (cmd === 'serviceDeviceShares') return sharesSeed
      return {}
    },
    async channelJoin(channel, cb) {
      if (joinError) throw new Error(joinError)
      this.channels.set(channel, cb)
    },
    async channelLeave(channel) {
      this.channels.delete(channel)
    },
  }
}

describe('DeviceChannels', () => {
  it('joins the device channel and pushes live events through the callback', async () => {
    const remote = makeRemote()
    const events = []
    const dc = new DeviceChannels(remote, (event, payload) => events.push({ event, payload }))
    await dc.subscribe('svc-a', 'Counter1', 'terminal')
    expect([...remote.channels.keys()]).toEqual(['services.svc-a.devices.Counter1.terminal'])

    const emit = remote.channels.get('services.svc-a.devices.Counter1.terminal')
    emit({ data: { message: 'Threshold reached', trace: { value: 10 } } })
    expect(events.filter((e) => e.event !== 'channelsChanged')).toHaveLength(1)
    expect(events[0].event).toBe('channelsChanged')
    expect(events[1].event).toBe('deviceEvent')
    expect(events[1].payload).toMatchObject({
      service: 'svc-a',
      device: 'Counter1',
      target: 'terminal',
      message: 'Threshold reached',
      trace: { value: 10 },
    })
    expect(typeof events[1].payload.timestamp).toBe('number')
  })

  it('fills shares from the render channel and seeds via serviceDeviceShares', async () => {
    const remote = makeRemote(null, { value: 1, total: 2, threshold: 10, at: 5 })
    const events = []
    const dc = new DeviceChannels(remote, (event, payload) => events.push({ event, payload }))
    await dc.subscribe('svc-a', 'Counter1', 'render')
    expect(remote.commands).toEqual([
      { cmd: 'serviceDeviceShares', payload: { service: 'svc-a', device: 'Counter1' } },
    ])
    // Seed applied from the command result (level-1 friendly, no live push needed).
    expect(events).toEqual([
      { event: 'channelsChanged', payload: undefined },
      { event: 'deviceShares', payload: { service: 'svc-a', device: 'Counter1', data: { value: 1, total: 2, threshold: 10, at: 5 } } },
    ])
    expect(dc.sharesFor('svc-a', 'Counter1')).toEqual({ value: 1, total: 2, threshold: 10, at: 5 })

    // Live render broadcasts carry RAW shares in message.data (not .data.data).
    events.length = 0
    const emit = remote.channels.get('services.svc-a.devices.Counter1.render')
    emit({ data: { value: 3, total: 73 } })
    expect(events).toEqual([
      { event: 'deviceShares', payload: { service: 'svc-a', device: 'Counter1', data: { value: 3, total: 73 } } },
    ])
    expect(dc.sharesFor('svc-a', 'Counter1')).toEqual({ value: 3, total: 73 })
  })

  it('tolerates an empty serviceDeviceShares seed (live updates still work)', async () => {
    const remote = makeRemote(null, undefined)
    const dc = new DeviceChannels(remote, () => {})
    await dc.subscribe('svc-a', 'Counter1', 'render')
    expect(dc.sharesFor('svc-a', 'Counter1')).toBeNull()
    const emit = remote.channels.get('services.svc-a.devices.Counter1.render')
    emit({ data: { ok: true } })
    expect(dc.sharesFor('svc-a', 'Counter1')).toEqual({ ok: true })
  })

  it('is idempotent on repeated subscribe and drops state on unsubscribe', async () => {
    const remote = makeRemote()
    const dc = new DeviceChannels(remote, () => {})
    await dc.subscribe('svc-a', 'D', 'event')
    await dc.subscribe('svc-a', 'D', 'event')
    expect([...remote.channels.keys()]).toEqual(['services.svc-a.devices.D.event'])
    expect(dc.targetsFor('svc-a', 'D')).toEqual(['event'])

    await dc.unsubscribe('svc-a', 'D', 'event')
    expect(remote.channels.size).toBe(0)
    expect(dc.targetsFor('svc-a', 'D')).toEqual([])
    expect(dc.list()).toEqual([])
  })

  it('drops shares when the render subscription is removed and clears on session end', async () => {
    const remote = makeRemote()
    const dc = new DeviceChannels(remote, () => {})
    await dc.subscribe('svc-a', 'D', 'render')
    const emit = remote.channels.get('services.svc-a.devices.D.render')
    emit({ data: { v: 1 } })
    await dc.unsubscribe('svc-a', 'D', 'render')
    expect(dc.sharesFor('svc-a', 'D')).toBeNull()

    await dc.subscribe('svc-a', 'D', 'notify')
    dc.clear()
    expect(dc.subscriptions.size).toBe(0)
    expect(dc.sharesFor('svc-a', 'D')).toBeNull()
  })

  it('propagates join failures to the caller', async () => {
    const remote = makeRemote('no access')
    const dc = new DeviceChannels(remote, () => {})
    await expect(dc.subscribe('svc-a', 'D', 'event')).rejects.toThrow('no access')
    expect(dc.subscriptions.size).toBe(0)
  })

  it('renders malformed channel messages defensively', async () => {
    const remote = makeRemote()
    const push = vi.fn()
    const dc = new DeviceChannels(remote, push)
    await dc.subscribe('svc-a', 'D', 'alert')
    const emit = remote.channels.get('services.svc-a.devices.D.alert')
    emit(null)
    expect(push).toHaveBeenCalledWith(
      'deviceEvent',
      {
        service: 'svc-a',
        device: 'D',
        target: 'alert',
        message: '',
        trace: null,
        timestamp: expect.any(Number),
      },
    )
  })
})
