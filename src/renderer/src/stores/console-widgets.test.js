import { describe, it, expect } from 'vitest'
import { isReactive, toRaw } from 'vue'
import { ConsoleWidgets } from './console-widgets.js'

describe('ConsoleWidgets (пины консоли)', () => {
  it('adds an action pin with unique id, spec kept as-is', () => {
    const w = new ConsoleWidgets()
    const spec = { type: 'action', requirements: {} }
    const pin = w.addAction('svc-a', 'Counter1', 'get.state', spec)
    expect(w.actions).toHaveLength(1)
    expect(pin.id).toBeTruthy()
    expect(w.actions[0]).toMatchObject({ id: pin.id, service: 'svc-a', device: 'Counter1', action: 'get.state' })
    expect(toRaw(w.actions[0].spec)).toBe(spec)
    const second = w.addAction('svc-a', 'Counter1', 'reset', {})
    expect(second.id).not.toBe(pin.id)
  })

  it('removes an action pin by id', () => {
    const w = new ConsoleWidgets()
    const a = w.addAction('s', 'd', 'one', {})
    w.addAction('s', 'd', 'two', {})
    w.removeAction(a.id)
    expect(w.actions.map((p) => p.action)).toEqual(['two'])
    w.removeAction('missing')
    expect(w.actions).toHaveLength(1)
  })

  it('pins a set of metrics as one card and removes it by id', () => {
    const w = new ConsoleWidgets()
    const names = ['counter.value', 'counter.total']
    const m = w.addMetrics('s', 'd', names)
    names.push('extra') // набор копируется на момент пина
    w.addAction('s', 'd', 'act', {})
    expect(w.metrics).toHaveLength(1)
    expect(w.metrics[0].metrics).toEqual(['counter.value', 'counter.total'])
    expect(w.metrics[0].service).toBe('s')
    w.removeMetrics(m.id)
    expect(w.metrics).toHaveLength(0)
    expect(w.actions).toHaveLength(1)
  })

  it('pins a device output for console capture and removes it by id', () => {
    const w = new ConsoleWidgets()
    const p = w.addPort('svc-a', 'Counter1', 'state.changed')
    expect(w.ports).toHaveLength(1)
    expect(w.ports[0]).toMatchObject({ id: p.id, service: 'svc-a', device: 'Counter1', port: 'state.changed' })
    const second = w.addPort('svc-a', 'Counter1', 'tick')
    expect(second.id).not.toBe(p.id)
    w.removePort(p.id)
    expect(w.ports.map((x) => x.port)).toEqual(['tick'])
    w.removePort('missing')
    expect(w.ports).toHaveLength(1)
  })

  it('a repeated pin of the same output is a no-op — one console row per port', () => {
    const w = new ConsoleWidgets()
    const p = w.addPort('svc-a', 'Counter1', 'state.changed')
    const again = w.addPort('svc-a', 'Counter1', 'state.changed')
    expect(w.ports).toHaveLength(1)
    expect(again.id).toBe(p.id)
    // Другие координаты — другие пины.
    w.addPort('svc-a', 'Counter2', 'state.changed')
    w.addPort('svc-b', 'Counter1', 'state.changed')
    expect(w.ports).toHaveLength(3)
    // После отвязки порт снова можно прикрепить.
    w.removePort(p.id)
    const fresh = w.addPort('svc-a', 'Counter1', 'state.changed')
    expect(fresh.id).not.toBe(p.id)
    expect(
      w.ports.filter((x) => x.service === 'svc-a' && x.device === 'Counter1' && x.port === 'state.changed')
    ).toHaveLength(1)
  })

  it('pin lists are reactive so panels re-render on add/remove', () => {
    const w = new ConsoleWidgets()
    expect(isReactive(w.actions)).toBe(true)
    expect(isReactive(w.ports)).toBe(true)
    w.addAction('s', 'd', 'act', {})
    expect(w.actions.length).toBe(1)
  })
})
