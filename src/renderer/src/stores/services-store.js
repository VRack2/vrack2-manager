import { reactive } from 'vue'
import { SessionBus } from './session-bus.js'

// Reactive-зеркало сервисов VRack2: начальный снимок + точечные обновления
// из канала 'manager.service' (события main-процесса 'services'/'service').
// Единый источник истины для ServiceList, ServiceView и будущих панелей.
export class ServicesStore {
  constructor() {
    this.state = reactive({ map: {}, ready: false, error: null })
    this.bus = null
  }

  attach() {
    this.bus = new SessionBus((msg) => {
      if (!msg) return
      if (msg.event === 'services') this.applySnapshot(msg.payload)
      else if (msg.event === 'service') this.applyUpdate(msg.payload)
      else if (msg.event === 'serviceError') this.applyError(msg.payload)
      else if (msg.event === 'status' && SessionBus.isDown(msg)) this.reset()
    })
    if (!this.bus.attach()) this.bus = null
  }

  detach() {
    if (this.bus) this.bus.detach()
  }

  // Запоздалая подписка: события уже могли уйти в окно до attach().
  // main держитmerged-снимок в сессии — забираем его один раз при монтировании.
  async pull() {
    if (!SessionBus.api('sync')) return
    const res = await SessionBus.call('sync')
    if (res && res.ok && res.data && res.data.services) this.applySnapshot(res.data.services)
  }

  applySnapshot(map) {
    this.state.map = map && typeof map === 'object' ? map : {}
    this.state.ready = true
    this.state.error = null
  }

  applyUpdate(svc) {
    if (!svc || !svc.id) return
    this.state.map[svc.id] = Object.assign({}, this.state.map[svc.id] || {}, svc)
  }

  applyError(message) {
    this.state.error = message || 'Сервисные обновления недоступны'
  }

  // При закрытии/ошибке сессии все данные связи устаревают — очищаем зеркало,
  // чтобы на экране не оставался «призрак» отключённого VRack2.
  reset() {
    this.state.map = {}
    this.state.ready = false
    this.state.error = null
  }

  get(id) {
    return this.state.map[id] || null
  }
}
