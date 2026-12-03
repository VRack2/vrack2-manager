// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { ServiceChannel } from './service-channel.js'

function makeRemote(snapshot = { 'svc-a': { id: 'svc-a', run: false } }, joinError = null) {
  const remote = {
    commands: [],
    channels: new Map(),
    async command(cmd, payload) {
      this.commands.push({ cmd, payload })
      if (cmd === 'serviceUpdateList') return snapshot
      return {}
    },
    async channelJoin(channel, cb) {
      if (joinError) throw new Error(joinError)
      this.channels.set(channel, cb)
    }
  }
  return remote
}

describe('ServiceChannel', () => {
  it('pushes the initial services snapshot and joins manager.service', async () => {
    const remote = makeRemote()
    const events = []
    const ch = new ServiceChannel(remote, (event, payload) => events.push({ event, payload }))
    await ch.start()
    expect(events).toEqual([{ event: 'services', payload: { 'svc-a': { id: 'svc-a', run: false } } }])
    expect([...remote.channels.keys()]).toEqual(['manager.service'])
    expect(ch.joined).toBe(true)
  })

  it('pushes each channel message with a service id as a "service" event', async () => {
    const remote = makeRemote()
    const events = []
    const ch = new ServiceChannel(remote, (event, payload) => events.push({ event, payload }))
    await ch.start()
    const emit = remote.channels.get('manager.service')
    emit({ data: { id: 'svc-a', run: true, errors: 3 } })
    expect(events[1]).toEqual({ event: 'service', payload: { id: 'svc-a', run: true, errors: 3 } })
  })

  it('ignores malformed channel messages', async () => {
    const remote = makeRemote()
    const push = vi.fn()
    const ch = new ServiceChannel(remote, push)
    await ch.start()
    const emit = remote.channels.get('manager.service')
    emit(null)
    emit({ data: null })
    emit({ data: { run: true } })
    expect(push).toHaveBeenCalledTimes(1) // только снимок 'services'
  })

  it('keeps a merged services map for late subscribers (sync replay)', async () => {
    const remote = makeRemote({ 'svc-a': { id: 'svc-a', run: false, errors: 0 } })
    const ch = new ServiceChannel(remote, () => {})
    await ch.start()
    const emit = remote.channels.get('manager.service')
    emit({ data: { id: 'svc-a', run: true } })
    emit({ data: { id: 'svc-new', run: false } })
    expect(ch.services['svc-a']).toEqual({ id: 'svc-a', run: true, errors: 0 })
    expect(ch.services['svc-new']).toEqual({ id: 'svc-new', run: false })
  })

  it('propagates join failures to the caller', async () => {
    const remote = makeRemote({}, 'no access')
    const ch = new ServiceChannel(remote, () => {})
    await expect(ch.start()).rejects.toThrow('no access')
    expect(ch.joined).toBe(false)
  })
})
