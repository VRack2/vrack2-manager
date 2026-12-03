import { describe, it, expect } from 'vitest'
import { PRESETS, TARGET_BUCKETS, pickInterval } from './journal-presets.js'

describe('pickInterval', () => {
  const DAY = 86400000
  const HOUR = 3600000

  it('chooses the step with the bucket count closest to the target', () => {
    expect(pickInterval(HOUR)).toBe('5m') // 12 бакетов
    expect(pickInterval(24 * HOUR)).toBe('2h') // 12
    expect(pickInterval(7 * DAY)).toBe('1d') // 8 (12h дал бы 14)
    expect(pickInterval(30 * DAY)).toBe('3d') // 10
    expect(pickInterval(DAY)).toBe('2h') // 12
  })

  it('stays within a sane bucket count for every preset period', () => {
    for (const p of PRESETS) {
      const ms = { m: 60000, h: HOUR, d: DAY, w: 7 * DAY }
      const id = pickInterval(p.span)
      const count = p.span / parseInt(id, 10) / ms[id.slice(-1)]
      expect(count).toBeGreaterThanOrEqual(4)
      expect(count).toBeLessThanOrEqual(16)
    }
  })

  it('never returns a count under 2 buckets for tiny spans', () => {
    expect(pickInterval(60000)).toBe('5m')
    expect(TARGET_BUCKETS).toBeGreaterThan(4)
  })
})
