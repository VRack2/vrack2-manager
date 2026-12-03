/**
 * Построитель динамической формы экшена из `requirements` экшена устройства.
 *
 * Wire-формат требования (vrack2-core validator):
 *   { type: 'string'|'number'|'boolean'|'object'|'array'|'any',
 *     require, default, description, message,
 *     rules: [{ name: 'minLength'|'maxLength'|'min'|'max'|'integer'
 *                    |'fields'|'contain', args }] }
 * `fields` — аргумент-карта вложенных полей object'а, `contain` — правило
 * элемента массива. Класс переводит это в дескрипторы полей, стартовые
 * значения, «структуру запроса» для показа и чистит payload перед отправкой
 * (значения без значения у необязательных полей не уходят на сервер).
 */
const INPUT_ATTRS = {
  min: 'min',
  max: 'max',
  minLength: 'minLength',
  maxLength: 'maxLength',
}

export class ActionFormBuilder {
  /** Дескрипторы полей формы по карте requirements (порядок сохраняется). */
  fields(requirements) {
    return Object.entries(requirements ?? {}).map(([name, rule]) => this.field(name, rule ?? {}))
  }

  field(name, rule) {
    const attrs = {}
    let fields = null
    let contain = null
    for (const sub of rule.rules ?? []) {
      if (INPUT_ATTRS[sub.name]) attrs[INPUT_ATTRS[sub.name]] = sub.args
      else if (sub.name === 'integer') attrs.step = 1
      else if (sub.name === 'fields') fields = this.fields(sub.args)
      else if (sub.name === 'contain') contain = this.field('item', sub.args)
    }
    return {
      name,
      type: rule.type ?? 'any',
      required: Boolean(rule.require),
      default: rule.default,
      description: rule.description ?? '',
      attrs,
      fields,
      contain,
    }
  }

  /** Стартовые значения модели формы (defaults из правил). */
  initial(requirements) {
    const model = {}
    for (const f of this.fields(requirements)) {
      const v = this.initialValue(f)
      if (v !== undefined) model[f.name] = v
    }
    return model
  }

  initialValue(f) {
    if (f.default !== undefined && f.default !== null) return f.default
    if (f.required) {
      if (f.type === 'boolean') return false
      if (f.type === 'object' && f.fields) return this.initial(Object.fromEntries(f.fields.map((x) => [x.name, x])))
      if (f.type === 'array') return []
      return undefined
    }
    return undefined
  }

  /**
   * Модель → payload: пустые необязательные поля вырезаются (сервер валидирует
   * присутствующие ключи), number приводится к числу. Возвращает
   * { data, errors } — errors непуст, если обязательное поле не заполнено.
   */
  payload(descriptors, model) {
    const data = {}
    const errors = {}
    for (const f of descriptors) {
      const clean = this.cleanValue(f, model[f.name], errors, f.name)
      if (clean === undefined && f.required && f.type !== 'object' && f.type !== 'array') {
        errors[f.name] = true
        continue
      }
      if (clean !== undefined) data[f.name] = clean
    }
    return { data, errors }
  }

  cleanValue(f, raw, errors, path) {
    if (f.type === 'number') {
      if (raw === '' || raw === null || raw === undefined) return undefined
      const n = Number(raw)
      return Number.isFinite(n) ? n : undefined
    }
    if (f.type === 'boolean') {
      if (raw === undefined || raw === null) return f.required ? false : undefined
      return Boolean(raw)
    }
    if (f.type === 'string') {
      if ((raw ?? '') === '') return undefined
      return String(raw)
    }
    if (f.type === 'array') {
      const list = Array.isArray(raw) ? raw : []
      if (!list.length) return undefined
      return list.map((item, i) => {
        const v = f.contain ? this.cleanValue(f.contain, item, errors, `${path}[${i}]`) : item
        return v === undefined ? item : v
      })
    }
    if (f.type === 'object' && f.fields) {
      const sub = this.payload(f.fields, raw ?? {})
      Object.assign(errors, sub.errors)
      if (!Object.keys(sub.data).length && !f.required) return undefined
      return sub.data
    }
    // 'any' и прочие: пустое значение не отправляем.
    if ((raw ?? '') === '') return undefined
    return raw
  }

  /**
   * «Структура запроса» для показа: строки вида `*number = 12 - Описание`,
   * вложенность object-полей и массивов отражена в children.
   */
  describe(requirements) {
    return this.fields(requirements).map((f) => this.describeField(f))
  }

  describeField(f) {
    let text = `${f.required ? '*' : ''}${f.type}`
    if (f.default !== undefined && f.default !== null) text += ` = ${JSON.stringify(f.default)}`
    if (f.description) text += ` - ${f.description}`
    const children = []
    if (f.fields) children.push(...f.fields.map((x) => this.describeField(x)))
    if (f.contain) children.push({ ...this.describeField(f.contain), name: 'contain []' })
    return { name: f.name, text, children }
  }
}
