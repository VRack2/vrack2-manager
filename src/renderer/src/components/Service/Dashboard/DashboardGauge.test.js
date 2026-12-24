import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DashboardGauge from './DashboardGauge.vue'

const descriptor = { kind: 'gauge', min: 0, max: 10, low: 0, high: 9 }

function mountGauge(over = {}) {
  return mount(DashboardGauge, { props: { value: 5, descriptor, ...over } })
}

describe('DashboardGauge', () => {
  it('renders the value with the unit', () => {
    expect(mountGauge({ unit: 'bar' }).find('.dash-gauge__value').text()).toBe('5bar')
    expect(mountGauge().find('.dash-gauge__value').text()).toBe('5')
  })

  it('renders a visible track with the fill up to the value position', () => {
    const w = mountGauge()
    expect(w.find('.dash-gauge__track').exists()).toBe(true)
    expect(w.find('.dash-gauge__fill').attributes('style')).toContain('width: 50%')
    expect(w.find('.dash-gauge__fill').classes()).not.toContain('dash-gauge__fill--alert')
  })

  it('renders the norm zone segment low..high over the track', () => {
    const zone = mountGauge().find('.dash-gauge__zone')
    expect(zone.exists()).toBe(true)
    expect(zone.attributes('style')).toContain('left: 0%')
    expect(zone.attributes('style')).toContain('width: 90%')
  })

  it('turns fill and value alert outside the low/high thresholds', () => {
    const w = mountGauge({ value: 9.5 })
    expect(w.find('.dash-gauge__fill').classes()).toContain('dash-gauge__fill--alert')
    expect(w.find('.dash-gauge__value').classes()).toContain('dash-gauge__value--alert')
  })

  it('clips the fill to the track edge outside min/max and marks alert', () => {
    const above = mountGauge({ value: 14 })
    expect(above.find('.dash-gauge__fill').attributes('style')).toContain('width: 100%')
    expect(above.find('.dash-gauge__fill').classes()).toContain('dash-gauge__fill--alert')

    const below = mountGauge({ value: -2 })
    expect(below.find('.dash-gauge__fill').attributes('style')).toContain('width: 0%')
  })

  it('renders no norm zone without thresholds and never alerts inside the scale', () => {
    const w = mountGauge({ descriptor: { kind: 'gauge', min: 0, max: 100, low: null, high: null } })
    expect(w.find('.dash-gauge__zone').exists()).toBe(false)
    expect(w.find('.dash-gauge__fill').attributes('style')).toContain('width: 5%')
    expect(w.find('.dash-gauge__fill').classes()).not.toContain('dash-gauge__fill--alert')
  })

  it('compact variant adds the compact class and keeps the same scale', () => {
    const w = mountGauge({ compact: true })
    expect(w.classes()).toContain('dash-gauge--compact')
    expect(w.find('.dash-gauge__track').exists()).toBe(true)
    expect(w.find('.dash-gauge__fill').attributes('style')).toContain('width: 50%')
  })

  it('compact variant renders the key/value line above the track', () => {
    const w = mountGauge({ compact: true, label: 'Давление' })
    const line = w.find('.dash-gauge__line')
    expect(line.exists()).toBe(true)
    expect(line.find('.dash-gauge__key').text()).toBe('Давление')
    expect(line.find('.dash-gauge__value').text()).toBe('5')
    expect(w.find('.dash-gauge__track').exists()).toBe(true)
  })

  it('compact variant without a label renders only the value in the line', () => {
    const w = mountGauge({ compact: true })
    expect(w.find('.dash-gauge__line').exists()).toBe(true)
    expect(w.find('.dash-gauge__key').exists()).toBe(false)
    expect(w.find('.dash-gauge__value').text()).toBe('5')
  })

  it('draws a red tick at every explicitly set threshold', () => {
    const w = mountGauge({
      descriptor: { kind: 'gauge', min: 0, max: 10, low: 0, high: 9, lowSet: true, highSet: true }
    })
    const ticks = w.findAll('.dash-gauge__tick')
    expect(ticks.length).toBe(2)
    expect(ticks[0].attributes('style')).toContain('left: 0%')
    expect(ticks[1].attributes('style')).toContain('left: 90%')
  })

  it('draws no tick for an empty low slot at the scale edge', () => {
    const w = mountGauge({
      descriptor: { kind: 'gauge', min: 0, max: 10, low: 0, high: 9, lowSet: false, highSet: true }
    })
    const ticks = w.findAll('.dash-gauge__tick')
    expect(ticks.length).toBe(1)
    expect(ticks[0].attributes('style')).toContain('left: 90%')
  })

  it('draws a single tick for an explicitly set low threshold', () => {
    const w = mountGauge({
      descriptor: { kind: 'gauge', min: 0, max: 10, low: 3, high: 10, lowSet: true, highSet: false }
    })
    const ticks = w.findAll('.dash-gauge__tick')
    expect(ticks.length).toBe(1)
    expect(ticks[0].attributes('style')).toContain('left: 30%')
  })

  it('draws no ticks without thresholds', () => {
    const w = mountGauge({
      descriptor: { kind: 'gauge', min: 0, max: 100, low: null, high: null, lowSet: false, highSet: false }
    })
    expect(w.findAll('.dash-gauge__tick').length).toBe(0)
  })

  it('compact variant keeps the threshold ticks', () => {
    const w = mountGauge({
      compact: true,
      descriptor: { kind: 'gauge', min: 0, max: 10, low: 0, high: 9, lowSet: true, highSet: true }
    })
    expect(w.classes()).toContain('dash-gauge--compact')
    const ticks = w.findAll('.dash-gauge__tick')
    expect(ticks.length).toBe(2)
    expect(ticks[0].attributes('style')).toContain('left: 0%')
    expect(ticks[1].attributes('style')).toContain('left: 90%')
  })
})