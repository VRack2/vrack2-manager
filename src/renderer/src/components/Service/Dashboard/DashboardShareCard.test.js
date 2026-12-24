import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import DashboardShareCard from './DashboardShareCard.vue'

function mountCard(over = {}) {
  return mount(DashboardShareCard, { props: { label: 'L', value: null, ...over } })
}

// happy-dom не применяет импортируемый CSS — правила чипа проверяем по
// исходнику dashboard-share-card.css.
function cssRuleBody(css, selector) {
  const match = css.match(new RegExp(`${selector.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))
  return match ? match[1] : ''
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

  it('discrete renders a status chip: lamp + label inside one pill, coloured by state', () => {
    const on = mountCard({ type: 'discrete', value: true })
    const chip = on.find('.dash-share__chip')
    expect(chip.exists()).toBe(true)
    expect(chip.classes()).toContain('dash-share__chip--on')
    expect(chip.find('.dash-share__lamp').classes()).toContain('dash-share__lamp--on')
    expect(chip.text()).toBe('L')
    expect(on.find('.dash-share__label').exists()).toBe(false)

    const off = mountCard({ type: 'discrete', value: false })
    expect(off.find('.dash-share__chip').classes()).toContain('dash-share__chip--off')
    expect(off.find('.dash-share__chip').find('.dash-share__lamp').classes()).not.toContain(
      'dash-share__lamp--on'
    )
    expect(off.find('.dash-share__label').exists()).toBe(false)

    const zero = mountCard({ type: 'discrete', value: 0 })
    expect(zero.find('.dash-share__chip').classes()).toContain('dash-share__chip--off')

    // Пустая метка — чип только с лампой, без текстового спана.
    const noLabel = mountCard({ label: '', type: 'discrete', value: true })
    expect(noLabel.find('.dash-share__chip__text').exists()).toBe(false)
    expect(noLabel.find('.dash-share__chip').find('.dash-share__lamp').exists()).toBe(true)
  })

  it('discrete chip spans the value block: full width, label left, lamp right', async () => {
    const { readFileSync } = await import('node:fs')
    // import.meta.url в happy-dom не file:, vitest запускается из корня проекта.
    const shareCardCss = readFileSync(
      'src/renderer/src/components/Service/Dashboard/dashboard-share-card.css',
      'utf8'
    )
    // Чип растянут на всю ширину блока значения, метка прижата влево…
    const chip = cssRuleBody(shareCardCss, '.dash-share__chip')
    expect(chip).toContain('width: 100%')
    expect(chip).toContain('display: flex')
    expect(chip).toContain('justify-content: flex-start')
    const wrapper = cssRuleBody(shareCardCss, '.dash-share__value--chip')
    expect(wrapper).toContain('justify-content: flex-start')
    // …лампа отодвинута вправо: «метка ————————— ●».
    expect(cssRuleBody(shareCardCss, '.dash-share__chip .dash-share__lamp')).toContain(
      'margin-left: auto'
    )
    // Фон по состоянию — на весь чип.
    expect(cssRuleBody(shareCardCss, '.dash-share__chip--on')).toContain('color-mix')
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
    expect(inside.find('.dash-gauge__value').text()).toBe('50')
    expect(inside.find('.dash-gauge__value').classes()).not.toContain('dash-gauge__value--alert')

    const outside = mountCard({ type: 'gauge<0:100:20:80>', value: 90 })
    expect(outside.find('.dash-gauge__value').classes()).toContain('dash-gauge__value--alert')

    const noThresholds = mountCard({ type: 'gauge<0:100>', value: 50 })
    expect(noThresholds.find('.dash-gauge__value').classes()).not.toContain('dash-gauge__value--alert')
  })

  it('scalar gauge renders the DashboardGauge widget with a visible scale', () => {
    const w = mountCard({ type: 'gauge<0:10:0:9>', value: 5, unit: 'bar' })
    expect(w.find('.dash-gauge').exists()).toBe(true)
    expect(w.find('.dash-gauge').classes()).not.toContain('dash-gauge--compact')
    expect(w.find('.dash-gauge__track').exists()).toBe(true)

    const zone = w.find('.dash-gauge__zone')
    expect(zone.attributes('style')).toContain('left: 0%')
    expect(zone.attributes('style')).toContain('width: 90%')

    expect(w.find('.dash-gauge__fill').attributes('style')).toContain('width: 50%')
    expect(w.find('.dash-gauge__fill').classes()).not.toContain('dash-gauge__fill--alert')
  })

  it('scalar gauge fill turns alert outside the low/high thresholds', () => {
    const outside = mountCard({ type: 'gauge<0:10:0:9>', value: 9.5 })
    expect(outside.find('.dash-gauge__fill').classes()).toContain('dash-gauge__fill--alert')
  })

  it('scalar gauge clips the fill to the track edge outside min/max', () => {
    const above = mountCard({ type: 'gauge<0:10:0:9>', value: 14 })
    expect(above.find('.dash-gauge__fill').attributes('style')).toContain('width: 100%')

    const below = mountCard({ type: 'gauge<0:10:0:9>', value: -2 })
    expect(below.find('.dash-gauge__fill').attributes('style')).toContain('width: 0%')
  })

  it('gauge without thresholds renders a track without the norm zone', () => {
    const w = mountCard({ type: 'gauge<0:10>', value: 5 })
    expect(w.find('.dash-gauge__track').exists()).toBe(true)
    expect(w.find('.dash-gauge__zone').exists()).toBe(false)
    expect(w.find('.dash-gauge__fill').attributes('style')).toContain('width: 50%')
  })

  it('container gauge rows render full-row compact gauges with scales', () => {
    const w = mountCard({ type: 'Record<string, gauge<0:10:0:9>>', value: { a: 5 }, unit: 'bar' })
    const row = w.find('.dash-share__row')
    expect(row.classes()).toContain('dash-share__row--gauge')
    expect(row.find('.dash-share__row__key').exists()).toBe(false)
    const gauge = row.find('.dash-gauge')
    expect(gauge.exists()).toBe(true)
    expect(gauge.classes()).toContain('dash-gauge--compact')
    expect(gauge.find('.dash-gauge__key').text()).toBe('a')
    expect(gauge.find('.dash-gauge__value').text()).toBe('5bar')
    expect(gauge.find('.dash-gauge__track').exists()).toBe(true)
    expect(gauge.find('.dash-gauge__fill').attributes('style')).toContain('width: 50%')
  })

  it('weight adds visual accent classes without touching order', () => {
    expect(mountCard({ value: 1, weight: 'major' }).classes()).toContain('dash-share--major')
    expect(mountCard({ value: 1, weight: 'minor' }).classes()).toContain('dash-share--minor')
    expect(mountCard({ value: 1, weight: 'normal' }).classes()).not.toContain('dash-share--major')
    // Без веса — базовый бордер: ни major-, ни minor-класса.
    const none = mountCard({ value: 1 })
    expect(none.classes()).not.toContain('dash-share--major')
    expect(none.classes()).not.toContain('dash-share--minor')
  })

  it('record of discrete renders key/lamp rows without value text', () => {
    const w = mountCard({ type: 'Record<string, discrete>', value: { fan: true, heat: true, pump: false } })
    expect(w.find('.dash-share__value').text()).not.toContain('{')
    const rows = w.findAll('.dash-share__row')
    expect(rows).toHaveLength(3)
    expect(rows[0].find('.dash-share__row__key').text()).toBe('fan')
    expect(rows[0].find('.dash-share__lamp').exists()).toBe(true)
    expect(rows[0].find('.dash-share__lamp').classes()).toContain('dash-share__lamp--on')
    expect(rows[0].text()).toBe('fan')
    expect(rows[2].find('.dash-share__lamp').exists()).toBe(true)
    expect(rows[2].find('.dash-share__lamp').classes()).not.toContain('dash-share__lamp--on')
    expect(rows[2].text()).toBe('pump')
  })

  it('record of gauge renders values with unit and alert colour per row', () => {
    const w = mountCard({
      type: 'Record<string, gauge<0:10:0:9>>',
      value: { boiler1: 4.4, boiler2: 9.5 },
      unit: 'bar'
    })
    const rows = w.findAll('.dash-share__row')
    expect(rows[0].find('.dash-gauge__key').text()).toBe('boiler1')
    expect(rows[0].find('.dash-gauge__value').text()).toBe('4.4bar')
    expect(rows[0].classes()).not.toContain('dash-share__row--alert')
    expect(rows[1].classes()).toContain('dash-share__row--alert')
    expect(rows[1].find('.dash-gauge__value').classes()).toContain('dash-gauge__value--alert')
  })

  it('array truncates to 4 rows with an «ещё N» remainder', () => {
    const w = mountCard({ type: 'Array<number>', value: [41, 29, 10, 5, 3] })
    expect(w.findAll('.dash-share__row:not(.dash-share__row--more)')).toHaveLength(4)
    expect(w.find('.dash-share__row--more').text()).toBe('… ещё 1')
  })

  it('array of objects renders «name · time» rows', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1700000000000)
    const w = mountCard({
      type: 'Array<{ name: string, at: timestamp }>',
      value: [{ name: 'tick-133', at: 1700000000000 - 5000 }]
    })
    expect(w.find('.dash-share__row').text()).toBe('tick-133 · 5 сек назад')
  })

  it('container type with mismatching value degrades to auto', () => {
    const w = mountCard({ type: 'Array<number>', value: 'run' })
    expect(w.find('.dash-share__rows').exists()).toBe(false)
    expect(w.find('.dash-share__value').text()).toBe('run')
  })
})