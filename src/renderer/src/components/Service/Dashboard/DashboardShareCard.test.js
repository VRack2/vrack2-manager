import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import DashboardShareCard from './DashboardShareCard.vue'

function mountCard(over = {}) {
  return mount(DashboardShareCard, { props: { label: 'L', value: null, ...over } })
}

afterEach(() => {
  vi.useRealTimers()
})

describe('DashboardShareCard', () => {
  it('formats values by the actual JSON type without options (unchanged behaviour)', () => {
    const number = mountCard({ value: 12.3456 })
    expect(number.find('.dash-share__value').text()).toBe('12.346')
    expect(number.find('.dash-share__lamp').exists()).toBe(false)

    const text = mountCard({ value: 'run' })
    expect(text.find('.dash-share__value').text()).toBe('run')

    const bool = mountCard({ value: true })
    expect(bool.find('.dash-share__value').text()).toBe('true')

    const object = mountCard({ value: { a: 1 } })
    expect(object.find('.dash-share__value').text()).toBe('{"a":1}')
  })

  it('missing value shows the no-data state', () => {
    const w = mountCard()
    expect(w.classes()).toContain('dash-share--missing')
    expect(w.find('.dash-share__value').text()).toBe('Нет данных')
  })

  it('unknown type degrades to auto', () => {
    const w = mountCard({ value: 7.5, type: 'weird' })
    expect(w.find('.dash-share__value').text()).toBe('7.5')
  })

  it('applies unit: suffix as-is, bytes on a 1024 base, ms as duration', () => {
    expect(mountCard({ value: 50, unit: '%' }).find('.dash-share__value').text()).toBe('50%')
    expect(mountCard({ value: 1536, unit: 'bytes' }).find('.dash-share__value').text()).toBe('1.5 KiB')
    expect(mountCard({ value: 3661000, unit: 'ms' }).find('.dash-share__value').text()).toBe('1h 1m')
  })

  it('counter: first snapshot shows the value, later ones the average rate and the last value', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000000)
    const w = mountCard({ type: 'counter', value: 100 })
    expect(w.find('.dash-share__value').text()).toBe('100')
    expect(w.find('.dash-share__note').exists()).toBe(false)

    vi.setSystemTime(1005000)
    await w.setProps({ value: 160 })
    // +60 событий за 5 секунд → 12/сек и мелкое «последнее».
    expect(w.find('.dash-share__value').text()).toBe('12/сек')
    expect(w.find('.dash-share__note').text()).toBe('последнее: 160')
  })

  it('counter falls back to auto formatting for non-numeric data', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(1000000)
    const w = mountCard({ type: 'counter', value: 100 })
    vi.setSystemTime(1002000)
    await w.setProps({ value: 'run' })
    expect(w.find('.dash-share__value').text()).toBe('run')
    expect(w.find('.dash-share__note').exists()).toBe(false)
  })

  it('discrete renders a lamp: green when truthy, red otherwise', () => {
    const on = mountCard({ type: 'discrete', value: true })
    expect(on.find('.dash-share__lamp').exists()).toBe(true)
    expect(on.find('.dash-share__lamp').classes()).toContain('dash-share__lamp--on')
    expect(on.find('.dash-share__value').text()).toBe('true')

    const off = mountCard({ type: 'discrete', value: false })
    expect(off.find('.dash-share__lamp').exists()).toBe(true)
    expect(off.find('.dash-share__lamp').classes()).not.toContain('dash-share__lamp--on')
    expect(off.find('.dash-share__value').text()).toBe('false')

    const zero = mountCard({ type: 'discrete', value: 0 })
    expect(zero.find('.dash-share__lamp').classes()).not.toContain('dash-share__lamp--on')
  })

  it('timestamp renders relative time; non-numeric data degrades to auto', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1700000000000)
    const rel = mountCard({ type: 'timestamp', value: 1700000000000 - 5000 })
    expect(rel.find('.dash-share__value').text()).toBe('5 сек назад')

    const fallback = mountCard({ type: 'timestamp', value: 'run' })
    expect(fallback.find('.dash-share__value').text()).toBe('run')
  })

  it('gauge colours the value only when out of the low/high thresholds', () => {
    const inside = mountCard({ type: 'gauge<0:100:20:80>', value: 50 })
    expect(inside.find('.dash-share__value').text()).toBe('50')
    expect(inside.find('.dash-share__value').classes()).not.toContain('dash-share__value--alert')

    const outside = mountCard({ type: 'gauge<0:100:20:80>', value: 90 })
    expect(outside.find('.dash-share__value').classes()).toContain('dash-share__value--alert')

    const noThresholds = mountCard({ type: 'gauge<0:100>', value: 500 })
    expect(noThresholds.find('.dash-share__value').classes()).not.toContain('dash-share__value--alert')
  })

  it('weight adds visual accent classes without touching order', () => {
    expect(mountCard({ value: 1, weight: 'major' }).classes()).toContain('dash-share--major')
    expect(mountCard({ value: 1, weight: 'minor' }).classes()).toContain('dash-share--minor')
    expect(mountCard({ value: 1, weight: 'normal' }).classes()).not.toContain('dash-share--major')
  })
})