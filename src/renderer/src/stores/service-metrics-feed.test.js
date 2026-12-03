import { describe, it, expect, vi } from 'vitest'
import { ServiceMetricsFeed } from './service-metrics-feed.js'

function rows(value) {
  return { ok: true, data: { rows: [{ time: 1000, value }] } }
}

describe('ServiceMetricsFeed', () => {
  it('queries serviceDeviceMetric for worker container without rss for non-isolated services', async () => {
    const command = vi.fn(() => Promise.resolve(rows(10)))
    const feed = new ServiceMetricsFeed(command, { sid: 'http-service' })
    const { points, error } = await feed.load(3600 * 1000)
    expect(error).toBe(null)
    const calls = command.mock.calls.map(([, p]) => p)
    expect(calls.map((p) => p.metric)).toEqual([
      'memory.heaptotal',
      'memory.heapused',
      'memory.external',
      'memory.arraybuffers'
    ])
    expect(calls.every((p) => p.service === 'worker::http-service' && p.device === 'service' && p.period === 'now-1h:now')).toBe(true)
    expect(points[0].memory).toEqual({ heapTotal: 10, heapUsed: 10, external: 10, arrayBuffers: 10 })
    expect(points[0].memory.rss).toBeUndefined()
  })

  it('includes rss first for isolated services', async () => {
    const command = vi.fn(() => Promise.resolve(rows(10)))
    const feed = new ServiceMetricsFeed(command, { sid: 'ai-demo-counter', isolated: true })
    await feed.load(3600 * 1000)
    expect(command.mock.calls[0][1].metric).toBe('memory.rss')
    const { points } = await feed.load(3600 * 1000)
    expect(points[0].memory.rss).toBe(10)
  })

  it('merges points from all metrics by time', async () => {
    const data = {
      'memory.heaptotal': [{ time: 1000, value: 20 }, { time: 1001, value: 21 }],
      'memory.heapused': [{ time: 1001, value: 12 }, { time: 1002, value: 13 }]
    }
    const command = vi.fn((_cmd, payload) =>
      Promise.resolve({ ok: true, data: { rows: data[payload.metric] || [] } })
    )
    const feed = new ServiceMetricsFeed(command, { sid: 's' })
    const { points } = await feed.load(3600 * 1000)
    expect(points.map((p) => p.t)).toEqual([1000000, 1001000, 1002000])
    expect(points[1].memory.heapTotal).toBe(21)
    expect(points[1].memory.heapUsed).toBe(12)
    expect(points[2].memory.heapUsed).toBe(13)
  })

  it('reports an error when every metric call fails', async () => {
    const command = vi.fn(() => Promise.resolve({ ok: false, error: 'Нет активной сессии' }))
    const feed = new ServiceMetricsFeed(command, { sid: 'music-stream' })
    const { points, error } = await feed.load(3600 * 1000)
    expect(points).toEqual([])
    expect(error).toBe('Нет активной сессии')
  })
})
