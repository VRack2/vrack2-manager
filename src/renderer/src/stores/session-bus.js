// Единая точка доступа renderer'а к шине активной сессии (window.v2.session).
// Оборачивает повторяющийся boilerplate: guard отсутствия IPC, подписку с
// последующим снятием, проверку «сессия мертва» и вызов методов API.
export class SessionBus {
  constructor(handler) {
    this.handler = handler
    this.off = null
  }

  static available() {
    return typeof window !== 'undefined' && !!(window.v2 && window.v2.session)
  }

  // Статус-событие закрытой/ошибочной сессии: все зеркальные данные устаревают.
  static isDown(msg) {
    const st = msg.payload && msg.payload.status
    return st === 'closed' || st === 'error'
  }

  // Метод session-API или null, если IPC/метод недоступен.
  static api(method) {
    if (!SessionBus.available()) return null
    const fn = window.v2.session[method]
    return typeof fn === 'function' ? fn : null
  }

  // Вызов метода session-API; null, если IPC/метод недоступен.
  static call(method, ...args) {
    const fn = SessionBus.api(method)
    return fn ? fn.apply(window.v2.session, args) : null
  }

  attach() {
    const on = SessionBus.api('on')
    if (!on) return false
    this.off = on((msg) => this.handler(msg))
    return true
  }

  detach() {
    if (this.off) {
      this.off()
      this.off = null
    }
  }
}
