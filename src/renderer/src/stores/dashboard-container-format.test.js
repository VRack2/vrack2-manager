import { describe, it, expect, vi, afterEach } from 'vitest'
import { DashboardContainerFormat } from './dashboard-container-format.js'
import { DashboardValueFormat } from './dashboard-value-format.js'
import { DashboardTypeParser } from './dashboard-type-parser.js'
import { messages } from '../i18n/messages.js'

// t-стаб: тот же каталог и интерполяция, что у useI18n, но без глобальной локали.
function ruT(key, vars) {
  let str = messages.ru[key]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.split('{' + k + '}').join(String(v))
  }
  return str
}

const parser = new DashboardTypeParser()
const format = new DashboardValueFormat(ruT)
const container = new DashboardContainerFormat(format, ruT)

afterEach(() => {
  vi.useRealTimers()
})

describe('DashboardContainerFormat', () => {
  it('formats Record<string, gauge> pairs with unit, norm colour and scale data', () => {
    vi.useFakeTimers()
    const desc = parser.parse('Record<string, gauge<0:10:0:9>>')
    const gaugeDesc = parser.parse('gauge<0:10:0:9>')
    const res = container.build({ boiler1: 4.4, boiler2: 9.5 }, desc, 'bar')
    expect(res.rows).toEqual([
      {
        key: 'boiler1',
        text: '4.4bar',
        lamp: null,
        alert: false,
        gauge: { value: 4.4, descriptor: gaugeDesc, unit: 'bar' }
      },
      {
        key: 'boiler2',
        text: '9.5bar',
        lamp: null,
        alert: true,
        gauge: { value: 9.5, descriptor: gaugeDesc, unit: 'bar' }
      }
    ])
    expect(res.hidden).toBe(0)
  })

  it('gauge item with non-numeric value degrades to text without scale data', () => {
    const desc = parser.parse('Record<string, gauge<0:10:0:9>>')
    const res = container.build({ a: 'run' }, desc, '')
    expect(res.rows).toEqual([{ key: 'a', text: 'run', lamp: null, alert: false }])
  })

  it('formats Record<string, discrete> with lamps', () => {
    const desc = parser.parse('Record<string, discrete>')
    const res = container.build({ fan: true, heat: true, pump: false }, desc, '')
    expect(res.rows).toEqual([
      { key: 'fan', text: 'true', lamp: 'on', alert: false },
      { key: 'heat', text: 'true', lamp: 'on', alert: false },
      { key: 'pump', text: 'false', lamp: 'off', alert: false }
    ])
  })

  it('formats Array of object literals as «value · value» in field order', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1700000000000)
    const desc = parser.parse('Array<{ name: string, at: timestamp }>')
    const res = container.build([{ name: 'tick-133', at: 1700000000000 - 5000 }], desc, '')
    expect(res.rows).toEqual([{ key: null, text: 'tick-133 · 5 сек назад', lamp: null, alert: false }])
  })

  it('applies the card unit to numeric array elements', () => {
    const desc = parser.parse('Array<number>')
    const res = container.build([41, 29], desc, '%')
    expect(res.rows.map((r) => r.text)).toEqual(['41%', '29%'])
  })

  it('formats scalar object literals as key: value pairs in literal order', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1700000000000)
    const desc = parser.parse('{ host: string, at: timestamp }')
    const res = container.build({ at: 1700000000000 - 60000, host: 'localhost' }, desc, '')
    expect(res.rows).toEqual([
      { key: 'host', text: 'localhost', lamp: null, alert: false },
      { key: 'at', text: '1 минуту назад', lamp: null, alert: false }
    ])
  })

  it('truncates to 4 rows and counts the rest as hidden', () => {
    const desc = parser.parse('Array<string>')
    const res = container.build(['a', 'b', 'c', 'd', 'e', 'f', 'g'], desc, '')
    expect(res.rows.map((r) => r.text)).toEqual(['a', 'b', 'c', 'd'])
    expect(res.hidden).toBe(3)
  })

  it('degrades to null when the value does not match the container type', () => {
    expect(container.build({ a: 1 }, parser.parse('Array<number>'), '')).toBe(null)
    expect(container.build([1, 2], parser.parse('Record<string, number>'), '')).toBe(null)
    expect(container.build([1, 2], parser.parse('{ a: number }'), '')).toBe(null)
    expect(container.build('run', parser.parse('Array<number>'), '')).toBe(null)
  })

  it('degrades to null when no rows survive (empty or key-less)', () => {
    expect(container.build([], parser.parse('Array<number>'), '')).toBe(null)
    expect(container.build({}, parser.parse('Record<string, number>'), '')).toBe(null)
    expect(container.build({ other: 1 }, parser.parse('{ a: number }'), '')).toBe(null)
  })

  it('nested containers inside items degrade to auto JSON without errors', () => {
    const desc = parser.parse('Array<Array<number>>')
    const res = container.build([[1, 2]], desc, '')
    expect(res.rows).toEqual([{ key: null, text: '[1,2]', lamp: null, alert: false }])
  })
})