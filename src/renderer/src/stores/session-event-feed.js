import { reactive } from 'vue'
import { SessionBus } from './session-bus.js'

// Базовый стор-зеркало push-ов сессии из main (WebSocket живёт только там).
// attach/detach к шине session.on, сброс при status closed/error, перетяжка
// снимка на 'channelsChanged', лента событий с ограничением по размеру.
// Потомки определяют: свою область (accepts), обработку 'deviceShares',
// дополнительные поля событий (eventFields), поля состояния (extraState)
// и snapshot-загрузку (pull).
let nextId = 1000

export class SessionEventFeed {
  constructor(maxEvents) {
    this.maxEvents = maxEvents
    this.bus = null
    this.state = reactive({ events: [], ready: false, error: null, ...this.extraState() })
  }

  attach() {
    this.bus = new SessionBus((msg) => this.onSessionEvent(msg))
    if (!this.bus.attach()) this.bus = null
  }

  detach() {
    if (this.bus) this.bus.detach()
  }

  onSessionEvent(msg) {
    if (!msg) return
    if (msg.event === 'status') {
      if (SessionBus.isDown(msg)) this.reset()
      return
    }
    // Отписки из других мест (консоль, панель устройства) меняют набор каналов — сверяемся со снимком.
    if (msg.event === 'channelsChanged') {
      this.pull()
      return
    }
    const p = msg.payload || {}
    if (!this.accepts(p)) return
    if (msg.event === 'deviceEvent') this.addEvent(p)
    else if (msg.event === 'deviceShares') this.onDeviceShares(p)
  }

  // Переопределяется потомком: какие payload'ы относятся к этому фиду.
  accepts() {
    return true
  }

  // Переопределяется потомком: обработка push 'deviceShares'.
  onDeviceShares() {}

  // Переопределяется потомком: поля записи ленты сверх общих.
  eventFields() {
    return {}
  }

  // Переопределяется потомком: дополнительные поля реактивного состояния.
  extraState() {
    return {}
  }

  addEvent(p) {
    this.state.events.push({
      id: nextId++,
      message: p.message ?? '',
      trace: p.trace ?? null,
      timestamp: p.timestamp ?? Date.now(),
      ...this.eventFields(p),
    })
    if (this.state.events.length > this.maxEvents) this.state.events.splice(0, this.state.events.length - this.maxEvents)
  }

  clear() {
    this.state.events.splice(0, this.state.events.length)
  }

  reset() {
    this.state.events = []
    this.state.ready = false
    this.state.error = null
  }
}
