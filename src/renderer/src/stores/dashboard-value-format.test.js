import { describe, it, expect } from 'vitest'
import { DashboardValueFormat } from './dashboard-value-format.js'
import { messages } from '../i18n/messages.js'

// t-стаб: тот же каталог и интерполяция, что у useI18n, но без глобальной локали.
function ruT(key, vars) {
  let str = messages.ru[key]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.split('{' + k + '}').join(String(v))
  }
  return str
}

const format = new DashboardValueFormat(ruT)

describe('DashboardValueFormat.auto', () => {
  it('formats by the actual JSON type (previous share-card behaviour)', () => {
    expect(format.auto(12.3456)).toBe('12.346')
    expect(format.auto(5)).toBe('5')
    expect(format.auto(NaN)).toBe('NaN')
    expect(format.auto(true)).toBe('true')
    expect(format.auto(false)).toBe('false')
    expect(format.auto('run')).toBe('run')
    expect(format.auto({ a: 1 })).toBe('{"a":1}')
    expect(format.auto([1, 2])).toBe('[1,2]')
    expect(format.auto(null)).toBe(null)
    expect(format.auto(undefined)).toBe(null)
  })
})

describe('DashboardValueFormat.number', () => {
  it('returns null for non-numeric values', () => {
    expect(format.number('50', '%')).toBe(null)
    expect(format.number(null, '%')).toBe(null)
    expect(format.number(NaN, 'bytes')).toBe(null)
  })

  it('formats plain numbers rounded to 3 decimals without a unit', () => {
    expect(format.number(12.3456, '')).toBe('12.346')
    expect(format.number(50, undefined)).toBe('50')
  })

  it('appends arbitrary units as a suffix', () => {
    expect(format.number(50, '%')).toBe('50%')
    expect(format.number(36.6, '°C')).toBe('36.6°C')
    expect(format.number(12.3456, 'rpm')).toBe('12.346rpm')
  })

  it('formats bytes on a 1024 base', () => {
    expect(format.number(500, 'bytes')).toBe('500 B')
    expect(format.number(1024, 'bytes')).toBe('1 KiB')
    expect(format.number(1536, 'bytes')).toBe('1.5 KiB')
    expect(format.number(1073741824, 'bytes')).toBe('1 GiB')
    expect(format.number(-2048, 'bytes')).toBe('-2 KiB')
    expect(format.number(1536, 'Bytes')).toBe('1.5 KiB')
  })

  it('formats ms as human-readable durations', () => {
    expect(format.number(250, 'ms')).toBe('250 ms')
    expect(format.number(45000, 'ms')).toBe('45s')
    expect(format.number(90000, 'ms')).toBe('1m 30s')
    expect(format.number(3661000, 'ms')).toBe('1h 1m')
    expect(format.number(86400000 + 3 * 3600000, 'ms')).toBe('1d 3h')
  })
})

describe('DashboardValueFormat.relativeTime', () => {
  const now = 1700000000000

  it('renders relative time with russian plural forms', () => {
    expect(format.relativeTime(now - 5000, now)).toBe('5 сек назад')
    expect(format.relativeTime(now - 60000, now)).toBe('1 минуту назад')
    expect(format.relativeTime(now - 2 * 60000, now)).toBe('2 минуты назад')
    expect(format.relativeTime(now - 5 * 60000, now)).toBe('5 минут назад')
    expect(format.relativeTime(now - 3600000, now)).toBe('1 час назад')
    expect(format.relativeTime(now - 2 * 3600000, now)).toBe('2 часа назад')
    expect(format.relativeTime(now - 86400000, now)).toBe('1 день назад')
    expect(format.relativeTime(now - 2 * 86400000, now)).toBe('2 дня назад')
    expect(format.relativeTime(now - 5 * 86400000, now)).toBe('5 дней назад')
    expect(format.relativeTime(now - 30 * 86400000, now)).toBe('1 месяц назад')
    expect(format.relativeTime(now - 2 * 30 * 86400000, now)).toBe('2 месяца назад')
  })

  it('clamps future timestamps to zero seconds', () => {
    expect(format.relativeTime(now + 10000, now)).toBe('0 сек назад')
  })

  it('returns null for non-numeric values (caller degrades to auto)', () => {
    expect(format.relativeTime('run', now)).toBe(null)
    expect(format.relativeTime(null, now)).toBe(null)
    expect(format.relativeTime(NaN, now)).toBe(null)
  })
})