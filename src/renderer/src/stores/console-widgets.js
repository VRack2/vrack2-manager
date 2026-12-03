import { reactive } from 'vue'

/**
 * Прикреплённые виджеты «Консоли» сессии (аналог ConsoleWidgets из
 * vrack2-manager): кнопки «В консоль» на страницах устройств кладут сюда
 * пин, панель консоли рендерит каждый пин своим виджетом. Пины живут,
 * пока жива сессия (компонент layout), между сессиями не сохраняются.
 */
export class ConsoleWidgets {
  constructor() {
    this.actions = reactive([])
    this.metrics = reactive([])
    this.ports = reactive([])
  }

  static makeId() {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
    return 'pin-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  }

  /** Прикрепить экшен устройства (spec — объект экшена из structure). */
  addAction(service, device, action, spec = {}) {
    const pin = { id: ConsoleWidgets.makeId(), service, device, action, spec }
    this.actions.push(pin)
    return pin
  }

  removeAction(id) {
    const i = this.actions.findIndex((p) => p.id === id)
    if (i !== -1) this.actions.splice(i, 1)
  }

  /**
   * Прикрепить набор метрик устройства — один пин = один график консоли
   * именно с этим набором. names — имена метрик из structure.
   */
  addMetrics(service, device, names) {
    const pin = { id: ConsoleWidgets.makeId(), service, device, metrics: [...names] }
    this.metrics.push(pin)
    return pin
  }

  removeMetrics(id) {
    const i = this.metrics.findIndex((p) => p.id === id)
    if (i !== -1) this.metrics.splice(i, 1)
  }

  /**
   * Прикрепить выход устройства — один пин = карточка «захвата выхода» в
   * консоли (команда serviceDeviceOutputListen). port — имя порта из
   * structure (direct === 'output'). Дедупликация на уровне консоли:
   * повторный пин того же выхода игнорируется (кнопку «В консоль» можно
   * жать сколько угодно, строчка в консоли остаётся одна) — возвращается
   * уже существующий пин.
   */
  addPort(service, device, port) {
    const existing = this.ports.find(
      (p) => p.service === service && p.device === device && p.port === port
    )
    if (existing) return existing
    const pin = { id: ConsoleWidgets.makeId(), service, device, port }
    this.ports.push(pin)
    return pin
  }

  removePort(id) {
    const i = this.ports.findIndex((p) => p.id === id)
    if (i !== -1) this.ports.splice(i, 1)
  }
}
