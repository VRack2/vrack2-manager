// Парсер опционального поля `type` стандарта дашбордов (vrack2.Dashboard v1).
// Закрытый словарь имён: примитивы string|number|boolean (как есть), семантика
// discrete|timestamp|counter, число со шкалой gauge<min:max[:low[:high]]>
// (слотов 2 или 4; low/high — пороги нормы). Контейнеры (Array<T>,
// Record<string,T>, { key: T }) и неизвестные имена — auto: рендер по
// фактическому JSON-типу значения. Результат — нормализованный дескриптор:
// { kind: 'auto' } либо { kind, min, max, low, high } (low/high — null без
// порогов). Имена распознаются без учёта регистра, аргументы gauge — числа
// (минусы и дроби допустимы); мусорная строка и кривой gauge → auto.
export class DashboardTypeParser {
  static NAMES = new Set(['string', 'number', 'boolean', 'discrete', 'timestamp', 'counter'])

  parse(expr) {
    if (typeof expr !== 'string') return { kind: 'auto' }
    const trimmed = expr.trim()
    if (!trimmed) return { kind: 'auto' }

    const gauge = /^gauge<([^<>]*)>$/i.exec(trimmed)
    if (gauge) return this.#gauge(gauge[1])

    const name = trimmed.toLowerCase()
    if (DashboardTypeParser.NAMES.has(name)) return { kind: name }
    return { kind: 'auto' }
  }

  // gauge<min:max> | gauge<min:max:low:high>; любое другое число слотов или
  // нечисловой слот → auto.
  #gauge(inner) {
    const slots = inner.split(':').map((s) => s.trim())
    if (slots.length !== 2 && slots.length !== 4) return { kind: 'auto' }
    const nums = slots.map((s) => (s === '' ? NaN : Number(s)))
    if (nums.some((n) => !Number.isFinite(n))) return { kind: 'auto' }
    return {
      kind: 'gauge',
      min: nums[0],
      max: nums[1],
      low: nums.length === 4 ? nums[2] : null,
      high: nums.length === 4 ? nums[3] : null
    }
  }
}