import { reactive } from 'vue'
import { SessionBus } from './session-bus.js'

// Live-shares дашборда: подписка на render-каналы упомянутых устройств через
// ту же поверхность, что и панели устройств (window.v2.session.channelSubscribe/
// channelUnsubscribe + push 'deviceShares' из main), чтение —
// value(deviceId, path) по dot-пути внутри shares (числа индексируют массивы:
// 'tracks.0.title'). Существование path не гарантировано: отсутствующий путь —
// «нет данных» (null), не ошибка. dispose() снимает все подписки и отцепляется.
export class DashboardShares {
  constructor(service) {
    this.service = service
    this.state = reactive({ shares: {} })
    this.joined = new Set()
    this.bus = null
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
      if (SessionBus.isDown(msg)) this.#clearShares()
      return
    }
    if (msg.event !== 'deviceShares') return
    const p = msg.payload || {}
    if (p.service !== this.service) return
    this.#setShares(p.device, p.data ?? null)
  }

  // Подписка на render-канал устройства; повторный id игнорируется.
  async join(deviceIds) {
    for (const id of new Set(deviceIds || [])) {
      if (this.joined.has(id)) continue
      if (!SessionBus.api('channelSubscribe')) continue
      const res = await SessionBus.call('channelSubscribe', this.service, id, 'render')
      if (res && res.ok) this.joined.add(id)
    }
  }

  async leave(deviceId) {
    this.joined.delete(deviceId)
    await SessionBus.call('channelUnsubscribe', this.service, deviceId, 'render')
    this.#setShares(deviceId, null)
  }

  // Live-значение shares[path]; null — устройства нет, пути нет или канал молчит.
  value(deviceId, path) {
    const shares = this.state.shares[deviceId]
    if (!shares || typeof path !== 'string' || !path) return null
    let current = shares
    for (const part of path.split('.')) {
      if (current === null || current === undefined) return null
      current = current[part]
    }
    return current === undefined ? null : current
  }

  // Снять все подписки, отцепиться от шины, очистить shares.
  async dispose() {
    const ids = [...this.joined]
    this.joined.clear()
    await Promise.all(ids.map((id) => SessionBus.call('channelUnsubscribe', this.service, id, 'render')))
    this.#clearShares()
    this.detach()
  }

  #setShares(device, data) {
    if (data === null) {
      delete this.state.shares[device]
      return
    }
    this.state.shares[device] = data
  }

  #clearShares() {
    this.state.shares = {}
  }
}