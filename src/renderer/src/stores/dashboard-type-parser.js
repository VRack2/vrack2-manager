// Парсер опционального поля `type` стандарта дашбордов (vrack2.Dashboard v1).
// Закрытый словарь имён: примитивы string|number|boolean (как есть), семантика
// discrete|timestamp|counter, число со шкалой gauge<min:max[:low[:high]]>
// (слотов 2 или 4; low/high — пороги нормы, пустой слот в 4-slot-форме —
// граница шкалы; lowSet/highSet — слот заполнен явно, пустой слот даёт
// значение границы без явного порога). Контейнеры любой вложенности:
// Array<T>, Record<string,T> (первый аргумент — литерал string) и объектный
// литерал { key: T, ... }. Дескриптор: { kind: 'auto' } | { kind, min, max,
// low, high, lowSet, highSet } (gauge) | { kind: 'array'|'record', inner } |
// { kind: 'object', fields: [{ name, type }] }. Имена распознаются без учёта
// регистра, аргументы gauge — числа (минусы и дроби допустимы). Мусор, кривые
// скобки, неизвестное имя (в том числе внутри контейнера — тогда весь
// контейнер) → auto.
export class DashboardTypeParser {
  static NAMES = new Set(['string', 'number', 'boolean', 'discrete', 'timestamp', 'counter'])

  parse(expr) {
    if (typeof expr !== 'string') return { kind: 'auto' }
    const trimmed = expr.trim()
    if (!trimmed) return { kind: 'auto' }

    const state = { s: trimmed, i: 0 }
    const desc = this.#type(state)
    // Невыполненный разбор или хвост после дескриптора → auto.
    if (desc === null || state.i !== state.s.length) return { kind: 'auto' }
    return desc
  }

  // Тип: объектный литерал | имя с аргументами (Array/Record/gauge) | скаляр.
  #type(state) {
    this.#ws(state)
    if (state.s[state.i] === '{') return this.#objectLiteral(state)

    const word = this.#word(state)
    if (word === null) return null
    if (state.s[state.i] !== '<') {
      const name = word.toLowerCase()
      return DashboardTypeParser.NAMES.has(name) ? { kind: name } : null
    }

    const lower = word.toLowerCase()
    if (lower === 'array') return this.#array(state)
    if (lower === 'record') return this.#record(state)
    if (lower === 'gauge') return this.#gauge(state)
    return null
  }

  // Array<T>: один аргумент; неизвестный/кривой inner → auto.
  #array(state) {
    if (!this.#eat(state, '<')) return null
    const inner = this.#type(state)
    if (inner === null || !this.#eat(state, '>')) return null
    if (inner.kind === 'auto') return { kind: 'auto' }
    return { kind: 'array', inner }
  }

  // Record<string, T>: первый аргумент — литерал string, далее тип значения.
  #record(state) {
    if (!this.#eat(state, '<')) return null
    const key = this.#word(state)
    if (key === null || key.toLowerCase() !== 'string') return null
    if (!this.#eat(state, ',')) return null
    const inner = this.#type(state)
    if (inner === null || !this.#eat(state, '>')) return null
    if (inner.kind === 'auto') return { kind: 'auto' }
    return { kind: 'record', inner }
  }

  // gauge<min:max> | gauge<min:max:low:high>; содержимое без вложенных скобок.
  // Пустой low/high в 4 слотах — граница шкалы (low → min, high → max);
  // lowSet/highSet показывают, задан ли порог явно (пустой слот — нет);
  // нечисловые заполненные слоты и 1/3 слота → null.
  #gauge(state) {
    if (!this.#eat(state, '<')) return null
    const end = state.s.indexOf('>', state.i)
    if (end === -1) return null
    const inner = state.s.slice(state.i, end)
    state.i = end + 1
    const slots = inner.split(':').map((s) => s.trim())
    if (slots.length !== 2 && slots.length !== 4) return null
    const scale = slots.slice(0, 2).map((s) => (s === '' ? NaN : Number(s)))
    if (scale.some((n) => !Number.isFinite(n))) return null
    if (slots.length === 2) {
      return {
        kind: 'gauge',
        min: scale[0],
        max: scale[1],
        low: null,
        high: null,
        lowSet: false,
        highSet: false
      }
    }
    for (const s of [slots[2], slots[3]]) {
      if (s !== '' && !Number.isFinite(Number(s))) return null
    }
    return {
      kind: 'gauge',
      min: scale[0],
      max: scale[1],
      low: slots[2] === '' ? scale[0] : Number(slots[2]),
      high: slots[3] === '' ? scale[1] : Number(slots[3]),
      lowSet: slots[2] !== '',
      highSet: slots[3] !== ''
    }
  }

  // { key: T, key2: T2 }; пустой литерал и неизвестный inner → auto.
  #objectLiteral(state) {
    if (!this.#eat(state, '{')) return null
    const fields = []
    for (;;) {
      this.#ws(state)
      if (state.s[state.i] === '}') {
        state.i++
        break
      }
      const name = this.#word(state)
      if (name === null || !this.#eat(state, ':')) return null
      const type = this.#type(state)
      if (type === null || type.kind === 'auto') return null
      fields.push({ name, type })
      this.#ws(state)
      if (state.s[state.i] === ',') {
        state.i++
        continue
      }
      if (state.s[state.i] === '}') continue
      return null
    }
    if (!fields.length) return null
    return { kind: 'object', fields }
  }

  #eat(state, ch) {
    if (ch) this.#ws(state)
    if (state.s[state.i] !== ch) return false
    state.i++
    return true
  }

  #ws(state) {
    while (/\s/.test(state.s[state.i] || '')) state.i++
  }

  // Имя-идентификатор (буква, далее буквы/цифры/подчёркивание) без учёта
  // регистра; пустое место → null.
  #word(state) {
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(state.s.slice(state.i))
    if (!m) return null
    state.i += m[0].length
    return m[0]
  }
}