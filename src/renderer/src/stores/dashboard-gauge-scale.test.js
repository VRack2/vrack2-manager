import { describe, it, expect } from 'vitest'
import { DashboardGaugeScale } from './dashboard-gauge-scale.js'

describe('DashboardGaugeScale', () => {
  const scale = new DashboardGaugeScale()

  it('fill returns the value position in percent of the min..max track', () => {
    expect(scale.fill(5, 0, 10)).toEqual({ left: 50, width: 0, right: 50, out: false })
    expect(scale.fill(0, 0, 10).left).toBe(0)
    expect(scale.fill(10, 0, 10).left).toBe(100)
    expect(scale.fill(-5, -10, 10).left).toBe(25)
  })

  it('fill clips values outside min..max to the track edge and flags out', () => {
    const below = scale.fill(-3, 0, 10)
    expect(below.left).toBe(0)
    expect(below.out).toBe(true)

    const above = scale.fill(14, 0, 10)
    expect(above.left).toBe(100)
    expect(above.out).toBe(true)
  })

  it('normZone returns the low..high segment in percent, clipped to the track', () => {
    expect(scale.normZone(0, 9, 0, 10)).toEqual({ left: 0, width: 90 })
    expect(scale.normZone(2, 8, 0, 10)).toEqual({ left: 20, width: 60 })
    expect(scale.normZone(0, 99, 0, 10)).toEqual({ left: 0, width: 100 })
    expect(scale.normZone(-5, 5, 0, 10)).toEqual({ left: 0, width: 50 })
  })

  it('normZone is null without thresholds or on a degenerate track', () => {
    expect(scale.normZone(null, null, 0, 10)).toBeNull()
    expect(scale.normZone(3, 3, 0, 10)).toEqual({ left: 30, width: 0 })
    expect(scale.normZone(0, 10, 5, 5)).toBeNull()
  })

  it('threshold returns the threshold position in percent, clipped to the track', () => {
    expect(scale.threshold(9, 0, 10)).toBe(90)
    expect(scale.threshold(0, 0, 10)).toBe(0)
    expect(scale.threshold(10, 0, 10)).toBe(100)
    expect(scale.threshold(-5, 0, 10)).toBe(0)
    expect(scale.threshold(14, 0, 10)).toBe(100)
    expect(scale.threshold(5, -10, 10)).toBe(75)
  })

  it('threshold is null on a non-finite threshold or a degenerate track', () => {
    expect(scale.threshold(null, 0, 10)).toBeNull()
    expect(scale.threshold(5, 5, 5)).toBeNull()
  })
})