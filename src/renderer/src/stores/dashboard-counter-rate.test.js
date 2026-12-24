import { describe, it, expect } from 'vitest'
import { DashboardCounterRate } from './dashboard-counter-rate.js'

describe('DashboardCounterRate', () => {
  it('first observation has no rate and keeps the last value', () => {
    const counter = new DashboardCounterRate()
    expect(counter.observe(100, 1000)).toEqual({ rate: null, last: 100 })
  })

  it('computes the average rate between two publications', () => {
    const counter = new DashboardCounterRate()
    counter.observe(100, 0)
    // +60 событий за 5 секунд → 12/сек.
    expect(counter.observe(160, 5000)).toEqual({ rate: 12, last: 160 })
  })

  it('a negative delta yields a negative rate', () => {
    const counter = new DashboardCounterRate()
    counter.observe(160, 0)
    expect(counter.observe(100, 4000).rate).toBe(-15)
  })

  it('same-millisecond publications (dt = 0) yield no rate but update history', () => {
    const counter = new DashboardCounterRate()
    counter.observe(100, 500)
    expect(counter.observe(150, 500)).toEqual({ rate: null, last: 150 })
    // Следующее наблюдение считает скорость от обновлённой истории.
    expect(counter.observe(250, 1500)).toEqual({ rate: 100, last: 250 })
  })

  it('non-numeric values do not touch history', () => {
    const counter = new DashboardCounterRate()
    counter.observe(100, 0)
    expect(counter.observe('run', 2000)).toEqual({ rate: null, last: 'run' })
    expect(counter.observe(null, 3000)).toEqual({ rate: null, last: null })
    // Скорость считается от последнего числового наблюдения.
    expect(counter.observe(200, 5000)).toEqual({ rate: 20, last: 200 })
  })

  it('reset clears the history', () => {
    const counter = new DashboardCounterRate()
    counter.observe(100, 0)
    counter.reset()
    expect(counter.observe(500, 1000)).toEqual({ rate: null, last: 500 })
  })
})