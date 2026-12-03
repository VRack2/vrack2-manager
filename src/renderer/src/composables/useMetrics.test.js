import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useMetrics } from './useMetrics.js'
import { SystemMetricsFeed } from '../stores/system-metrics-feed.js'

function makeCommand() {
  return vi.fn(() =>
    Promise.resolve({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 42 }] } })
  )
}

describe('useMetrics', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('loads real points on start and repolls on the interval', async () => {
    const command = makeCommand()
    const { state, start, stop } = useMetrics({ feed: new SystemMetricsFeed(command) })
    start()
    expect(command).toHaveBeenCalledTimes(7)
    await vi.advanceTimersByTimeAsync(0)
    expect(state.history.length).toBe(1)
    expect(state.history[0].memory.rss).toBe(42)
    expect(state.error).toBe(null)
    await vi.advanceTimersByTimeAsync(state.intervalMs)
    expect(command).toHaveBeenCalledTimes(14)
    stop()
    await vi.advanceTimersByTimeAsync(state.intervalMs * 2)
    expect(command).toHaveBeenCalledTimes(14)
  })

  it('exposes an error instead of inventing data when the server refuses', async () => {
    const command = vi.fn(() => Promise.resolve({ ok: false, error: 'Permission denied' }))
    const { state, start, stop } = useMetrics({ feed: new SystemMetricsFeed(command) })
    start()
    await vi.advanceTimersByTimeAsync(0)
    expect(state.history).toEqual([])
    expect(state.error).toBe('Permission denied')
    stop()
  })

  it('refetches immediately when the period changes', async () => {
    const command = makeCommand()
    const { start, setPeriod, stop } = useMetrics({ feed: new SystemMetricsFeed(command) })
    start()
    await vi.advanceTimersByTimeAsync(0)
    setPeriod(3600 * 1000)
    await vi.advanceTimersByTimeAsync(0)
    const lastPayload = command.mock.calls[command.mock.calls.length - 1][1]
    expect(lastPayload.period).toBe('now-1h:now')
    stop()
  })

  it('a refresh arriving during a running load re-loads right away', async () => {
    let resolveLoad
    const feed = { load: vi.fn(() => new Promise((r) => { resolveLoad = r })) }
    const { state, refresh, stop } = useMetrics({ feed })
    refresh()
    refresh() // пока загрузка в полёте (быстрый выбор второй метрики) — не теряем
    expect(feed.load).toHaveBeenCalledTimes(1)
    resolveLoad({ points: [{ t: 1 }], error: null })
    await vi.advanceTimersByTimeAsync(0)
    expect(feed.load).toHaveBeenCalledTimes(2)
    resolveLoad({ points: [{ t: 2 }], error: null })
    await vi.advanceTimersByTimeAsync(0)
    expect(state.history).toEqual([{ t: 2 }])
    stop()
  })
})
