import { useI18n } from '../composables/useI18n.js'

// Форматирование значений дашборда по опциональным полям стандарта:
// `unit` (bytes — по 1024 KiB/MiB/GiB, ms — человекочитаемая длительность вида
// «1h 5m», прочие — суффикс как есть) и тип timestamp (относительное время
// «N … назад» по мс от эпохи). auto — формат по фактическому JSON-типу
// (прежнее поведение share-карточек: числа округляются до 3 знаков, булевы —
// true/false, остальное — JSON). Нечисловой value — number()/relativeTime()
// возвращают null, вызывающий сам решает деградацию (auto).
export class DashboardValueFormat {
  constructor(t) {
    this.t = t || useI18n().t
  }

  // Прежнее форматирование share-карточки по фактическому типу значения.
  auto(value) {
    if (value === null || value === undefined) return null
    if (typeof value === 'number') return Number.isFinite(value) ? this.#round3(value) : String(value)
    if (typeof value === 'boolean') return value ? 'true' : 'false'
    if (typeof value === 'string') return value
    try {
      return JSON.stringify(value)
    } catch (e) {
      return String(value)
    }
  }

  // Число с unit: bytes/ms — специальный формат, иначе — суффикс как есть.
  // Нечисловой value — null (вызывающий деградирует в auto); пустой unit —
  // число без суффикса.
  number(value, unit) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null
    const u = typeof unit === 'string' ? unit.trim() : ''
    if (!u) return this.#round3(value)
    const key = u.toLowerCase()
    if (key === 'bytes') return this.#bytes(value)
    if (key === 'ms') return this.#duration(value)
    return this.#round3(value) + u
  }

  #round3(value) {
    return String(Math.round(value * 1000) / 1000)
  }

  // timestamp: относительное время («5 сек назад», «минуту назад», …).
  // Нечисло → null (вызывающий деградирует в auto).
  relativeTime(value, now = Date.now()) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null
    const diff = Math.max(0, now - value)
    const sec = Math.floor(diff / 1000)
    if (sec < 60) return this.#ago(sec, 'Sec', '')
    if (sec < 3600) {
      const n = Math.floor(sec / 60)
      return this.#ago(n, 'Min', String(this.#pluralIndex(n)))
    }
    if (sec < 86400) {
      const n = Math.floor(sec / 3600)
      return this.#ago(n, 'Hour', String(this.#pluralIndex(n)))
    }
    if (sec < 30 * 86400) {
      const n = Math.floor(sec / 86400)
      return this.#ago(n, 'Day', String(this.#pluralIndex(n)))
    }
    const n = Math.floor(diff / 2592000000)
    return this.#ago(n, 'Month', String(this.#pluralIndex(n)))
  }

  #ago(n, scale, suffix) {
    const word = this.t(`svc.dash.ago${scale}${suffix}`)
    return this.t('svc.dash.agoRel', { n, word })
  }

  // Индекс русской формы множественного числа (1/2/5);en-каталог дублирует
  // формы под теми же ключами.
  #pluralIndex(n) {
    if (n % 10 === 1 && n % 100 !== 11) return 1
    if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) return 2
    return 5
  }

  // bytes по 1024: B/KiB/MiB/GiB/TiB/PiB.
  #bytes(value) {
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
    const abs = Math.abs(value)
    let i = 0
    while (i < units.length - 1 && abs >= 1024 ** (i + 1)) i++
    const n = abs / 1024 ** i
    const decimals = n >= 100 ? 0 : n >= 10 ? 1 : 2
    const sign = value < 0 ? '-' : ''
    return `${sign}${Number(n.toFixed(decimals))} ${units[i]}`
  }

  // ms → человекочитаемая длительность: «250 ms», «45s», «1m 30s», «1h 5m», «2d 3h».
  #duration(value) {
    const sign = value < 0 ? '-' : ''
    const abs = Math.abs(value)
    if (abs < 1000) return `${sign}${Math.round(abs * 1000) / 1000} ms`
    if (abs < 60000) return `${sign}${Math.round((abs / 1000) * 1000) / 1000}s`
    if (abs < 3600000) {
      const m = Math.floor(abs / 60000)
      const s = Math.round((abs % 60000) / 1000)
      return `${sign}${m}m ${s}s`
    }
    if (abs < 86400000) {
      const h = Math.floor(abs / 3600000)
      const m = Math.round((abs % 3600000) / 60000)
      return `${sign}${h}h ${m}m`
    }
    const d = Math.floor(abs / 86400000)
    const h = Math.round((abs % 86400000) / 3600000)
    return `${sign}${d}d ${h}h`
  }
}