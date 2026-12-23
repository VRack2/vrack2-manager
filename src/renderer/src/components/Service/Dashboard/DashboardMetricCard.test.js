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
})