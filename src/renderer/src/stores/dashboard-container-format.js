// Форматирование контейнерных значений share-карточки по внутреннему типу:
// Record<string,T> и объектный литерал — пары «key: value» (value по T),
// Array<T> — по строке на элемент (value по T), Array<{...}> — строки
// «value · value» с полями в порядке литерала. Элементы-скаляры форматируются
// так же, как скалярные карточки (gauge — число с unit и цветом нормы,
// discrete — лампа, timestamp — «N назад», остальное — auto); вложенные
// контейнеры деградируют в auto (JSON). Не более MAX_ROWS строк, остаток —
// счётчик hidden («… ещё N»). Значение не совпало с контейнерным типом или
// строк не получилось — null (вызывающий деградирует в auto).
export class DashboardContainerFormat {
  static MAX_ROWS = 4

  constructor(valueFormat, t) {
    this.format = valueFormat
    this.t = t || ((key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key))
  }

  // Возвращает { rows: [{ key, text, lamp, alert }], hidden } или null.
  // key — метка пары (null для элементов массива), lamp — 'on'|'off'|null,
  // hidden — сколько строк не влезло в лимит.
  build(value, descriptor, unit) {
    if (!descriptor || descriptor.kind === 'auto') return null

    let rows = null
    if (descriptor.kind === 'array' && Array.isArray(value)) {
      rows = this.#arrayRows(value, descriptor.inner, unit)
    } else if (descriptor.kind === 'record' && this.#isPlainObject(value)) {
      rows = Object.entries(value).map(([key, v]) => ({ key, ...this.#item(v, descriptor.inner, unit) }))
    } else if (descriptor.kind === 'object' && this.#isPlainObject(value)) {
      rows = this.#literalRows(value, descriptor.fields, unit)
    } else {
      return null
    }

    if (!rows.length) return null
    const max = DashboardContainerFormat.MAX_ROWS
    return { rows: rows.slice(0, max), hidden: rows.length > max ? rows.length - max : 0 }
  }

  #arrayRows(list, inner, unit) {
    return list.map((v) => {
      if (inner.kind === 'object') {
        const text = this.#literalText(v, inner.fields, unit)
        return { key: null, text: text !== null ? text : this.format.auto(v), lamp: null, alert: false }
      }
      return { key: null, ...this.#item(v, inner, unit) }
    })
  }

  // Пары key: value по полям литерала, в порядке полей; только присутствующие
  // в значении ключи. Пустой результат → null (вызывающий деградирует в auto).
  #literalRows(obj, fields, unit) {
    const rows = []
    for (const field of fields) {
      if (!Object.prototype.hasOwnProperty.call(obj, field.name)) continue
      rows.push({ key: field.name, ...this.#item(obj[field.name], field.type, unit) })
    }
    return rows
  }

  // Тексты полей массива-объектов через разделитель « · »; нет ни одного
  // поля → null.
  #literalText(obj, fields, unit) {
    if (!this.#isPlainObject(obj)) return null
    const parts = []
    for (const field of fields) {
      if (Object.prototype.hasOwnProperty.call(obj, field.name)) {
        parts.push(this.#item(obj[field.name], field.type, unit).text)
      }
    }
    return parts.length ? parts.join(' · ') : null
  }

  // Форматирование одного элемента по его дескриптору. Gauge отдаёт также
  // структурированные данные { value, descriptor, unit } — вызывающий рендерит
  // их виджетом DashboardGauge (compact); text остаётся для склейки строк
  // массива-объектов.
  #item(value, desc, unit) {
    if (desc.kind === 'gauge') {
      const withUnit = this.format.number(value, unit)
      const text = withUnit !== null ? withUnit : this.format.auto(value)
      const alert =
        desc.low !== null && desc.high !== null && (value < desc.low || value > desc.high)
      const structured =
        typeof value === 'number' && Number.isFinite(value)
          ? { gauge: { value, descriptor: desc, unit: typeof unit === 'string' ? unit : '' } }
          : {}
      return { text, lamp: null, alert, ...structured }
    }
    if (desc.kind === 'discrete') {
      return { text: this.format.auto(value), lamp: value ? 'on' : 'off', alert: false }
    }
    if (desc.kind === 'timestamp') {
      const relative = this.format.relativeTime(value)
      return { text: relative !== null ? relative : this.format.auto(value), lamp: null, alert: false }
    }
    if (desc.kind === 'number' || desc.kind === 'counter') {
      const withUnit = this.format.number(value, unit)
      return { text: withUnit !== null ? withUnit : this.format.auto(value), lamp: null, alert: false }
    }
    // string/boolean/auto и вложенные контейнеры — формат по фактическому типу.
    return { text: this.format.auto(value), lamp: null, alert: false }
  }

  #isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
  }
}