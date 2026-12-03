import { describe, it, expect, vi } from 'vitest'
import { DeviceMetricsFeed } from './device-metrics-feed.js'

const rows = (t, v) => ({ ok: true, data: { rows: [{ time: t, value: v }] } })

function makeCommand(map) {
  return vi.fn(async (cmd, payload) => map[payload.metric] ?? { ok: false, error: 'no metric' })
}

describe('DeviceMetricsFeed', () => {
  it('loads only the selected metrics with device params, period and precision', async () => {
    const command = makeCommand({ 'counter.value': rows(1000, 7), 'counter.total': rows(1000, 42) })
    const feed = new DeviceMetricsFeed(command, 'ai-demo-counter', 'Counter1')
    feed.setMetrics(['counter.value', 'counter.total'])
    const { points, error } = await feed.load(6 * 3600 * 1000)
    expect(command).toHaveBeenCalledTimes(2)
    expect(command.mock.calls[0][0]).toBe('serviceDeviceMetric')
    expect(command.mock.calls[0][1]).toMatchObject({
      service: 'ai-demo-counter',
      device: 'Counter1',
      metric: 'counter.value',
      period: 'now-6h:now',
      precision: '3m',
    })
    expect(points).toEqual([{ t: 1000000, m: { 'counter.value': 7, 'counter.total': 42 } }])
    expect(error).toBeNull()
  })

  it('re-reads the selection on every load', async () => {
    const command = makeCommand({ a: rows(1, 1), b: rows(1, 2) })
    const feed = new DeviceMetricsFeed(command, 'svc', 'Dev')
    feed.setMetrics(['a'])
    await feed.load(60000)
    feed.setMetrics(['b'])
    const { points } = await feed.load(60000)
    expect(command.mock.calls.map((c) => c[1].metric)).toEqual(['a', 'b'])
    expect(points[0].m).toEqual({ b: 2 })
  })

  it('reports an error when all metric commands fail', async () => {
    const feed = new DeviceMetricsFeed(makeCommand({}), 'svc', 'Dev')
    feed.setMetrics(['missing'])
    const { error } = await feed.load(60000)
    expect(error).toBe('no metric')
  })

  it('empty selection loads nothing (feed reports empty — panel guards the poll)', async () => {
    const command = vi.fn()
    const feed = new DeviceMetricsFeed(command, 'svc', 'Dev')
    const { points, error } = await feed.load(60000)
    expect(command).not.toHaveBeenCalled()
    expect(points).toEqual([])
    expect(error).toBe('empty')
  })
})
