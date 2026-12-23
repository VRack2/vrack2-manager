import { describe, it, expect } from 'vitest'
import { DashboardMetricResolver } from '../stores/dashboard-metric-resolver.js'

const resolver = new DashboardMetricResolver()

describe('DashboardMetricResolver', () => {
  it('defaults period to now-1h:now when the block does not declare one', () => {
    const [spec] = resolver.resolveBlock('svc', { id: 'Counter1', metrics: [{ metric: 'counter.value' }] })
    expect(spec.period).toBe('now-1h:now')
  })

  it('keeps a declared period as-is', () => {
    const [spec] = resolver.resolveBlock('svc', { id: 'Counter1', metrics: [{ metric: 'counter.value', period: 'now-24h:now' }] })
    expect(spec.period).toBe('now-24h:now')
  })

  it('resolves the default container to the service and the block device', () => {
    const [spec] = resolver.resolveBlock('svc', { id: 'Counter1', metrics: [{ metric: 'counter.value' }] })
    expect(spec).toMatchObject({ service: 'svc', device: 'Counter1', metric: 'counter.value' })
  })

  it('resolves a worker container to the Service device of worker::<svc>', () => {
    const [spec] = resolver.resolveBlock('svc', { id: 'Counter1', metrics: [{ metric: 'mem.rss', container: 'worker::svc' }] })
    expect(spec).toMatchObject({ service: 'worker::svc', device: 'Service', metric: 'mem.rss' })
  })

  it('resolves the vrack2 container to the platform with the string device "system"', () => {
    const [spec] = resolver.resolveBlock('svc', { id: 'Counter1', metrics: [{ metric: 'memory.rss', container: 'vrack2' }] })
    expect(spec).toMatchObject({ service: 'vrack2', device: 'system', metric: 'memory.rss' })
    expect(spec.device).not.toBe('Counter1')
  })

  it('every resolved spec carries a string device (serviceDeviceMetric requires it)', () => {
    const specs = resolver.resolve('svc', {
      version: 1,
      devices: [
        { id: 'A', metrics: [{ metric: 'a.x' }] },
        { id: 'B', metrics: [{ metric: 'b.y', container: 'vrack2' }] },
        { id: 'C', metrics: [{ metric: 'c.z', container: 'worker::svc' }] }
      ],
    })
    expect(specs.every((s) => typeof s.device === 'string' && s.device.length > 0)).toBe(true)
  })

  it('resolve flattens all blocks in display order', () => {
    const specs = resolver.resolve('svc', {
      version: 1,
      devices: [
        { id: 'A', metrics: [{ metric: 'a.x' }] },
        { id: 'B' },
        { id: 'C', metrics: [{ metric: 'c.y', container: 'worker::svc' }] },
      ],
    })
    expect(specs).toHaveLength(2)
    expect(specs[0]).toMatchObject({ service: 'svc', device: 'A', metric: 'a.x' })
    expect(specs[1]).toMatchObject({ service: 'worker::svc', device: 'Service', metric: 'c.y' })
  })

  it('resolveBlock tolerates blocks without metrics', () => {
    expect(resolver.resolveBlock('svc', { id: 'B' })).toEqual([])
    expect(resolver.resolveBlock('svc', null)).toEqual([])
  })
})