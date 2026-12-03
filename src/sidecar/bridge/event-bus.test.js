// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { EventBus } from './event-bus.js'

describe('EventBus', () => {
  it('delivers a channel+payload to every attached sink', () => {
    const bus = new EventBus()
    const a = []
    const b = []
    bus.attach((channel, payload) => a.push([channel, payload]))
    bus.attach((channel, payload) => b.push([channel, payload]))
    bus.send('session:event', { event: 'status', payload: { status: 'connected' } })
    expect(a).toEqual([['session:event', { event: 'status', payload: { status: 'connected' } }]])
    expect(b).toEqual(a)
  })

  it('stops delivering after detach (socket closed)', () => {
    const bus = new EventBus()
    const sent = []
    const detach = bus.attach((channel) => sent.push(channel))
    detach()
    bus.send('mcp:event', {})
    expect(sent).toEqual([])
  })

  it('a broken sink must not stop the others', () => {
    const bus = new EventBus()
    const sent = []
    bus.attach(() => {
      throw new Error('socket is dead')
    })
    bus.attach((channel) => sent.push(channel))
    bus.send('session:event', {})
    expect(sent).toEqual(['session:event'])
  })
})
