import { describe, it, expect } from 'vitest'
import {
  normalizeStats,
  normalizeLog,
  mergeLogs,
  filterJournal,
  entryKey,
  logRows
} from './journal-adapter.js'

describe('normalizeStats', () => {
  it('accepts t/e bucket shape', () => {
    const s = normalizeStats({
      start: 1000,
      end: 2000,
      interval: '1d',
      total: 4,
      buckets: [{ t: 1000, e: 2000, senders: [{ device: 'A', byType: { port: 4 } }] }]
    })
    expect(s.period).toEqual({ start: 1000, end: 2000 })
    expect(s.buckets[0]).toEqual({ t: 1000, e: 2000, senders: [{ device: 'A', byType: { port: 4 } }] })
  })

  it('accepts flat start/end bucket shape', () => {
    const s = normalizeStats({
      start: 0,
      end: 10,
      interval: '1w',
      total: 0,
      buckets: [{ start: 0, end: 10 }]
    })
    expect(s.buckets[0]).toEqual({ t: 0, e: 10, senders: [] })
    expect(s.total).toBe(0)
  })

  it('survives empty input', () => {
    const s = normalizeStats(undefined)
    expect(s.period).toEqual({ start: 0, end: 0 })
    expect(s.buckets).toEqual([])
  })

  it('clamps aligned buckets to the requested period', () => {
    const s = normalizeStats({
      start: 1000,
      end: 3000,
      interval: '1h',
      total: 2,
      buckets: [
        { start: 500, end: 1500, senders: [{ device: 'A', byType: { port: 1 } }] },
        { start: 2500, end: 3500, senders: [] }
      ]
    })
    expect(s.buckets.map((b) => [b.t, b.e])).toEqual([
      [1000, 1500],
      [2500, 3000]
    ])
  })

  it('drops buckets fully outside the period', () => {
    const s = normalizeStats({
      start: 1000,
      end: 2000,
      buckets: [{ start: 0, end: 500 }, { start: 1500, end: 2000 }]
    })
    expect(s.buckets.map((b) => [b.t, b.e])).toEqual([[1500, 2000]])
  })
})

describe('normalizeLog / logRows', () => {
  it('normalizes array entries', () => {
    const j = normalizeLog({
      enabled: true,
      entries: [{ t: 1, device: 'A', type: 'port', value: 'x' }],
      total: 7,
      dropped: 0
    })
    expect(j.enabled).toBe(true)
    expect(j.entries.count).toBe(1)
    expect(j.entries.rows).toHaveLength(1)
    expect(j.total).toBe(7)
  })

  it('normalizes {rows} entries with explicit count', () => {
    const j = normalizeLog({
      enabled: true,
      entries: { count: 9, rows: [{ t: 1 }] },
      total: 9,
      dropped: 3
    })
    expect(j.entries.count).toBe(9)
    expect(j.entries.rows).toHaveLength(1)
    expect(j.dropped).toBe(3)
  })

  it('defaults captions and empty rows', () => {
    const j = normalizeLog({})
    expect(logRows({})).toEqual([])
    expect(j.entries.captions.length).toBeGreaterThan(0)
  })
})

describe('entryKey', () => {
  it('includes port and separates distinct events', () => {
    expect(entryKey({ t: 1, l: 2, device: 'A', type: 'port', port: 5 })).toBe(
      entryKey({ t: 1, l: 2, device: 'A', type: 'port', port: 5 })
    )
    expect(entryKey({ t: 1, l: 2, device: 'A', type: 'port', port: 5 })).not.toBe(
      entryKey({ t: 1, l: 2, device: 'A', type: 'port', port: 6 })
    )
  })
})

describe('mergeLogs', () => {
  it('deduplicates, sorts ascending and cuts to limit', () => {
    const a = { entries: [{ t: 2, device: 'A', type: 'port' }, { t: 3, device: 'A', type: 'port' }] }
    const b = { entries: [{ t: 1, device: 'A', type: 'error' }, { t: 2, device: 'A', type: 'port' }] }
    const m = mergeLogs([a, b], 2)
    expect(m.enabled).toBeUndefined()
    expect(m.entries.map((e) => e.t)).toEqual([1, 2])
  })
})

describe('filterJournal', () => {
  const raw = normalizeLog({
    enabled: true,
    entries: [
      { t: 100, device: 'A', type: 'port', value: 1 },
      { t: 200, device: 'B', type: 'port', value: 2 },
      { t: 300, device: 'A', type: 'error', value: 3 }
    ],
    total: 99
  })

  it('narrows to the bucket window', () => {
    const j = filterJournal(raw, { window: { t: 150, e: 250 } })
    expect(j.entries.rows.map((e) => e.t)).toEqual([200])
    expect(j.entries.count).toBe(1)
  })

  it('filters by device', () => {
    const j = filterJournal(raw, { device: 'A' })
    expect(j.entries.rows.map((e) => e.t)).toEqual([100, 300])
  })

  it('keeps the newest rows within the limit', () => {
    const j = filterJournal(raw, { limit: 2 })
    expect(j.entries.rows.map((e) => e.t)).toEqual([200, 300])
  })

  it('passes through empty journals', () => {
    const empty = normalizeLog({ entries: [] })
    expect(filterJournal(empty, { window: { t: 0, e: 1 } }).entries.rows).toEqual([])
  })
})
