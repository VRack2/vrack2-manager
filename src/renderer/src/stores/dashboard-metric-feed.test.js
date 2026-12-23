import { describe, it, expect, vi } from 'vitest'
import { DashboardMetricFeed } from './dashboard-metric-feed.js'

function makeCommand(map) {
  return vi.fn(async (cmd, payload) => map[payload.metric] ?? { ok: false, error: 'no metric' })
}

describe('DashboardMetricFeed', () => {
  it('queries serviceDeviceMetric with the resolved spec params and the declared period', async () => {
    const rows = { ok: true, data: { rows: [{ time: 1000, value: 3 }] } }
    const command = makeCommand({ 'counter.value': rows })
    const feed = new DashboardMetricFeed(command, {
      service: 'svc',
      device: 'Counter1',
      metric: 'counter.value',
      period: 'now-1h:now',
      container: null
    })
    const { points, error } = await feed.load(6 * 3600 * 1000)
    expect(command.mock.calls[0][0]).toBe('serviceDeviceMetric')
    expect(command.mock.calls[0][1]).toMatchObject({
      service: 'svc',
      device: 'Counter1',
      metric: 'counter.value',
      period: 'now-1h:now'
    })
    expect(command.mock.calls[0][1].container).toBeUndefined()
    expect(points).toEqual([{ t: 1000000, m: { 'counter.value': 3 } }])
    expect(error).toBeNull()
  })

  it('forwards the container param when the spec declares one', async () => {
    const command = makeCommand({ 'mem.rss': { ok: true, data: { rows: [] } } })
    const feed = new DashboardMetricFeed(command, {
      service: 'worker::svc',
      device: 'Service',
      metric: 'mem.rss',
      period: 'now-1h:now',
      container: 'worker::svc'
    })
    await feed.load(3600 * 1000)
    expect(command.mock.calls[0][1]).toMatchObject({
      service: 'worker::svc',
      device: 'Service',
      container: 'worker::svc'
    })
  })

  it('a failing request surfaces as feed error without points (chart shows inline error)', async () => {
    const feed = new DashboardMetricFeed(makeCommand({}), {
      service: 'svc',
      device: 'Counter1',
      metric: 'missing',
      period: 'now-1h:now',
      container: null
    })
    const { points, error } = await feed.load(3600 * 1000)
    expect(points).toEqual([])
    expect(error).toBe('no metric')
  })

  it('without a declared period falls back to the period expression of periodMs', async () => {
    const command = makeCommand({ 'x.y': { ok: true, data: { rows: [] } } })
    const feed = new DashboardMetricFeed(command, { service: 'svc', device: 'D', metric: 'x.y', period: null, container: null })
    await feed.load(6 * 3600 * 1000)
    expect(command.mock.calls[0][1].period).toBe('now-6h:now')
  })
})