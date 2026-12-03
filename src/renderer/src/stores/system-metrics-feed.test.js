import { describe, it, expect, vi } from 'vitest'
import { SystemMetricsFeed } from './system-metrics-feed.js'

function rows(times) {
  return { ok: true, data: { rows: times.map((t, i) => ({ time: t, value: i + 1 })) } }
}

describe('SystemMetricsFeed', () => {
  it('merges memory and traffic rows into points sorted by time', async () => {
    const command = vi.fn((cmd, payload) => {
      if (payload.metric === 'memory.rss') return Promise.resolve(rows([1000, 2000]))
      if (payload.metric === 'byte.send') return Promise.resolve(rows([1500]))
      return Promise.resolve({ ok: true, data: { rows: [] } })
    })
    const feed = new SystemMetricsFeed(command)
    const { points, error } = await feed.load(6 * 3600 * 1000)
    expect(error).toBe(null)
    expect(points.map((p) => p.t)).toEqual([1000000, 1500000, 2000000])
    expect(points[0].memory.rss).toBe(1)
    expect(points[1].bytes.send).toBe(1)
    expect(points[2].memory.rss).toBe(2)
    expect(points[0].bytes.receive).toBe(null)
  })

  it('queries serviceDeviceMetric with vrack2/system/wsprovider specs and period expression', async () => {
    const command = vi.fn(() => Promise.resolve({ ok: true, data: { rows: [] } }))
    const feed = new SystemMetricsFeed(command)
    await feed.load(3600 * 1000)
    expect(command).toHaveBeenCalledTimes(7)
    const calls = command.mock.calls.map(([, p]) => p)
    expect(command.mock.calls.every(([cmd]) => cmd === 'serviceDeviceMetric')).toBe(true)
    expect(calls.every((p) => p.service === 'vrack2' && p.period === 'now-1h:now' && p.precision === '30s')).toBe(true)
    expect(calls.filter((p) => p.device === 'system')).toHaveLength(5)
    expect(calls.filter((p) => p.device === 'wsprovider')).toHaveLength(2)
  })

  it('formats precision as a bucket interval spec', async () => {
    expect(SystemMetricsFeed.precision(3600 * 1000)).toBe('30s')
    expect(SystemMetricsFeed.precision(24 * 3600 * 1000)).toBe('12m')
    expect(SystemMetricsFeed.precision(7 * 24 * 3600 * 1000)).toBe('84m')
    expect(SystemMetricsFeed.precision(30 * 24 * 3600 * 1000)).toBe('6h')
  })

  it('keeps null values as null instead of converting them to 0', async () => {
    const command = vi.fn((cmd, payload) => {
      if (payload.metric === 'memory.heapused') {
        return Promise.resolve({
          ok: true,
          data: { rows: [{ time: 1000, value: 25 }, { time: 2000, value: null }, { time: 3000, value: 27 }] }
        })
      }
      return Promise.resolve({ ok: true, data: { rows: [] } })
    })
    const feed = new SystemMetricsFeed(command)
    const { points } = await feed.load(6 * 3600 * 1000)
    expect(points.map((p) => p.memory.heapUsed)).toEqual([25, null, 27])
  })

  it('reports an error when every metric call fails', async () => {
    const command = vi.fn(() => Promise.resolve({ ok: false, error: 'Нет активной сессии' }))
    const feed = new SystemMetricsFeed(command)
    const { points, error } = await feed.load(6 * 3600 * 1000)
    expect(points).toEqual([])
    expect(error).toBe('Нет активной сессии')
  })

  it('formats period expressions for minutes, hours and days', () => {
    expect(SystemMetricsFeed.periodExpr(15 * 60 * 1000)).toBe('now-15m:now')
    expect(SystemMetricsFeed.periodExpr(6 * 3600 * 1000)).toBe('now-6h:now')
    expect(SystemMetricsFeed.periodExpr(24 * 3600 * 1000)).toBe('now-1d:now')
  })
})
