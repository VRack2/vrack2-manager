import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DashboardMetricCard from './DashboardMetricCard.vue'

const spec = { service: 'svc-a', device: 'Counter1', metric: 'counter.value', period: 'now-1h:now' }

function rowsFor(values) {
  const now = Math.floor(Date.now() / 1000)
  return values.map((v, i) => ({ time: now - (values.length - 1 - i) * 60, value: v }))
}

function commandReturning(rows) {
  return vi.fn(async () => ({ ok: true, data: { rows } }))
}

function mountCard(command, over = {}) {
  return mount(DashboardMetricCard, { props: { command, spec, label: 'Counter', ...over } })
}

// Числа с суффиксами из строки статистики — не зависят от локали подписей.
function statNumbers(wrapper) {
  return wrapper.find('.dash-metric__stats').text().match(/-?\d+(?:\.\d+)?[kMG]?/g)
}

describe('DashboardMetricCard', () => {
  it('shows the label, the current value and min/max/avg from feed points', async () => {
    const w = mountCard(commandReturning(rowsFor([10, 20.456, 5])))
    await flushPromises()
    expect(w.find('.dash-metric__label').text()).toBe('Counter')
    expect(w.find('.dash-metric__value').text()).toBe('5')
    // min 5, max 20.456 → 20.46, avg (10+20.456+5)/3 → 11.82.
    expect(statNumbers(w)).toEqual(['5', '20.46', '11.82'])
    w.unmount()
  })

  it('formats values compactly: integers as-is, big numbers with k/M suffixes', async () => {
    const w = mountCard(commandReturning(rowsFor([10, 12400, 1300000])))
    await flushPromises()
    expect(w.find('.dash-metric__value').text()).toBe('1.3M')
    // min 10, max 1.3M, avg (10+12400+1300000)/3 → 437k.
    expect(statNumbers(w)).toEqual(['10', '1.3M', '437k'])
    w.unmount()
  })

  it('renders the sparkline polyline from the same points', async () => {
    const w = mountCard(commandReturning(rowsFor([10, 20, 5])))
    await flushPromises()
    const line = w.find('.dash-spark__svg polyline')
    expect(line.exists()).toBe(true)
    expect(line.attributes('points').split(' ')).toHaveLength(3)
    w.unmount()
  })

  it('shows an empty card with a dash when the feed has no points', async () => {
    const w = mountCard(commandReturning([]))
    await flushPromises()
    expect(w.find('.dash-metric__value').text()).toBe('—')
    expect(w.find('.dash-metric__value').classes()).toContain('dash-metric__value--empty')
    expect(w.find('.dash-metric__stats').exists()).toBe(false)
    expect(w.find('.dash-metric__error').exists()).toBe(false)
    expect(w.find('.dash-spark__svg').exists()).toBe(false)
    w.unmount()
  })

  it('shows the feed error inline without dropping the card', async () => {
    const command = vi.fn(async () => ({ ok: false, error: 'no such metric' }))
    const w = mountCard(command)
    await flushPromises()
    expect(w.find('.dash-metric__error').text()).toContain('no such metric')
    expect(w.find('.dash-metric__value').text()).toBe('—')
    expect(w.find('.dash-metric__label').text()).toBe('Counter')
    w.unmount()
  })

  it('counter shows the increment over the period as the main number with a small note', async () => {
    const w = mountCard(commandReturning(rowsFor([10, 30, 70])), { type: 'counter' })
    await flushPromises()
    // Инкремент за период = разница последней и первой точки: 70 − 10 = 60.
    expect(w.find('.dash-metric__value').text()).toBe('60')
    expect(w.find('.dash-metric__note').text()).toBe('за период')
    // Спарклайн — те же точки.
    expect(w.find('.dash-spark__svg polyline').exists()).toBe(true)
    w.unmount()
  })

  it('counter without points shows an empty card without the note', async () => {
    const w = mountCard(commandReturning([]), { type: 'counter' })
    await flushPromises()
    expect(w.find('.dash-metric__value').text()).toBe('—')
    expect(w.find('.dash-metric__note').exists()).toBe(false)
    w.unmount()
  })

  it('gauge colours the current value only when out of the low/high thresholds', async () => {
    const inside = mountCard(commandReturning(rowsFor([50])), { type: 'gauge<0:100:20:80>' })
    await flushPromises()
    expect(inside.find('.dash-metric__value').text()).toBe('50')
    expect(inside.find('.dash-metric__value').classes()).not.toContain('dash-metric__value--alert')
    inside.unmount()

    const outside = mountCard(commandReturning(rowsFor([90])), { type: 'gauge<0:100:20:80>' })
    await flushPromises()
    expect(outside.find('.dash-metric__value').classes()).toContain('dash-metric__value--alert')
    outside.unmount()

    const noThresholds = mountCard(commandReturning(rowsFor([500])), { type: 'gauge<0:100>' })
    await flushPromises()
    expect(noThresholds.find('.dash-metric__value').classes()).not.toContain('dash-metric__value--alert')
    noThresholds.unmount()
  })

  it('gauge lays the sparkline over a track with the norm segment', async () => {
    const w = mountCard(commandReturning(rowsFor([3, 5])), { type: 'gauge<0:10:0:9>' })
    await flushPromises()
    const norm = w.find('.dash-spark__norm')
    expect(norm.exists()).toBe(true)
    expect(norm.classes()).not.toContain('dash-spark__norm--alert')
    expect(norm.attributes('style')).toContain('left: 0%')
    expect(norm.attributes('style')).toContain('width: 90%')
    // Линия поверх шкалы — polyline остаётся.
    expect(w.find('.dash-spark__svg polyline').exists()).toBe(true)
    w.unmount()
  })

  it('gauge norm segment turns alert when the current value is out of thresholds', async () => {
    const w = mountCard(commandReturning(rowsFor([9.5])), { type: 'gauge<0:10:0:9>' })
    await flushPromises()
    expect(w.find('.dash-spark__norm').classes()).toContain('dash-spark__norm--alert')
    expect(w.find('.dash-metric__value').classes()).toContain('dash-metric__value--alert')
    w.unmount()
  })

  it('no track segment without gauge thresholds or gauge type', async () => {
    const plain = mountCard(commandReturning(rowsFor([5])))
    await flushPromises()
    expect(plain.find('.dash-spark__norm').exists()).toBe(false)
    plain.unmount()

    const noThresholds = mountCard(commandReturning(rowsFor([5])), { type: 'gauge<0:10>' })
    await flushPromises()
    expect(noThresholds.find('.dash-spark__norm').exists()).toBe(false)
    noThresholds.unmount()
  })

  it('unit formats the main number and the stats row like shares', async () => {
    const w = mountCard(commandReturning(rowsFor([1536, 2048])), { unit: 'bytes' })
    await flushPromises()
    expect(w.find('.dash-metric__value').text()).toBe('2 KiB')
    const stats = w.find('.dash-metric__stats').text()
    expect(stats).toContain('1.5 KiB')
    expect(stats).toContain('2 KiB')
    w.unmount()
  })

  it('unknown type degrades to the previous compact formatting', async () => {
    const w = mountCard(commandReturning(rowsFor([12400])), { type: 'weird' })
    await flushPromises()
    expect(w.find('.dash-metric__value').text()).toBe('12.4k')
    w.unmount()
  })

  it('weight adds visual accent classes to the card', async () => {
    const major = mountCard(commandReturning(rowsFor([5])), { weight: 'major' })
    await flushPromises()
    expect(major.classes()).toContain('dash-metric--major')
    major.unmount()

    const minor = mountCard(commandReturning(rowsFor([5])), { weight: 'minor' })
    await flushPromises()
    expect(minor.classes()).toContain('dash-metric--minor')
    minor.unmount()

    // normal и без веса — базовый бордер: ни major-, ни minor-класса.
    const normal = mountCard(commandReturning(rowsFor([5])), { weight: 'normal' })
    await flushPromises()
    expect(normal.classes()).not.toContain('dash-metric--major')
    expect(normal.classes()).not.toContain('dash-metric--minor')
    normal.unmount()

    const none = mountCard(commandReturning(rowsFor([5])))
    await flushPromises()
    expect(none.classes()).not.toContain('dash-metric--major')
    expect(none.classes()).not.toContain('dash-metric--minor')
    none.unmount()
  })
})