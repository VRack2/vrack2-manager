import { reactive } from 'vue'
import { SessionBus } from './session-bus.js'

// Реестр подписок на каналы устройств: реф-счёт по ключу (service, device,
// target), чтобы channelUnsubscribe одного потребителя не рвал канал другим.
// Первый acquire — реальный channelSubscribe, последний release — реальный
// channelUnsubscribe. Бэк stateless по «кому»: повторный subscribe коротко
// возвращает Ok без seed'а (канал уже открыт), поэтому после render-acquire
// зеркало добирается снимком deviceChannels. Реактивное зеркало shares
// наполняется push-ом 'deviceShares'; 'channelsChanged' — примирение с
// фактическими каналами (снимок `channels`): живые держатели без канала
// переподписываются; обрыв сессии (closed/error) — сброс рефов и зеркала.
// forceLeave (консоль) рвёт канал реально, держатели остаются и по
// channelsChanged переподписываются.
export class ChannelRegistry {
  constructor() {
    // key -> { service, device, target, count }: живые держатели канала.
    this.refs = new Map()
    this.state = reactive({ shares: {} })
    this.bus = null
    // `${service}|${device}`: ждём seed-push после реального subscribe.
    this.pendingSeeds = new Set()
    this.reconcileQueued = false
    this.reconciling = null
  }

  static key(service, device, target) {
    return `${service}|${device}|${target}`
  }

  static deviceKey(service, device) {
    return `${service}|${device}`
  }

  attach() {
    this.detach()
    this.bus = new SessionBus((msg) => this.onSessionEvent(msg))
    if (!this.bus.attach()) this.bus = null
  }

  detach() {
    if (this.bus) this.bus.detach()
    this.bus = null
  }

  onSessionEvent(msg) {
    if (!msg) return
    if (msg.event === 'status') {
      if (SessionBus.isDown(msg)) this.#reset()
      return
    }
    if (msg.event === 'deviceShares') {
      const p = msg.payload || {}
      this.pendingSeeds.delete(ChannelRegistry.deviceKey(p.service, p.device))
      this.#setShares(p.service, p.device, p.data ?? null)
      return
    }
    if (msg.event === 'channelsChanged') this.#scheduleReconcile()
  }

  /** Реактивные shares render-канала устройства; null — данных нет. */
  sharesFor(service, device) {
    const byDevice = this.state.shares[service]
    return (byDevice && byDevice[device]) ?? null
  }

  /** Потребитель берёт канал: первый держатель реально подписывается в бэке. */
  async acquire(service, device, target) {
    this.#ensureBus()
    const key = ChannelRegistry.key(service, device, target)
    const entry = this.refs.get(key)
    if (entry) {
      entry.count += 1
      return { ok: true }
    }
    const first = { service, device, target, count: 1 }
    this.refs.set(key, first)
    const res = await this.#realSubscribe(service, device, target)
    if (!res || !res.ok) {
      first.count -= 1
      if (first.count <= 0) this.refs.delete(key)
      return res
    }
    return res
  }

  /** Потребитель отпускает канал: последний держатель реально отписывается. */
  async release(service, device, target) {
    this.#ensureBus()
    const key = ChannelRegistry.key(service, device, target)
    const entry = this.refs.get(key)
    if (entry && entry.count > 1) {
      entry.count -= 1
      return { ok: true }
    }
    this.refs.delete(key)
    return this.#realUnsubscribe(service, device, target)
  }

  /** Консоль: канал реально уходит с платформы, но держатели остаются —
   *  по channelsChanged они переподписываются (примирение). */
  async forceLeave(service, device, target) {
    this.#ensureBus()
    return this.#realUnsubscribe(service, device, target)
  }

  /** Наследованная подписка (снимок после Ctrl+R / чужой держатель): бэк её
   *  держит, потребитель за неё отвечает — увеличиваем счёт без вызова бэка. */
  adopt(service, device, targets) {
    for (const target of targets || []) {
      const entry = this.refs.get(ChannelRegistry.key(service, device, target))
      if (entry) entry.count += 1
      else this.refs.set(ChannelRegistry.key(service, device, target), { service, device, target, count: 1 })
    }
  }

  #ensureBus() {
    if (!this.bus) this.attach()
  }

  async #realSubscribe(service, device, target) {
    const render = target === 'render'
    const seedKey = render ? ChannelRegistry.deviceKey(service, device) : null
    if (render) this.pendingSeeds.add(seedKey)
    const res = await SessionBus.call('channelSubscribe', service, device, target)
    // Короткий путь: бэк вернул Ok без seed'а — канал уже был открыт. Чтобы
    // потребитель не сидел на пустом зеркале, наполняем его снимком.
    if (render && res && res.ok && this.pendingSeeds.has(seedKey)) {
      await this.#fillFromSnapshot(service, device)
    }
    if (render) this.pendingSeeds.delete(seedKey)
    return res
  }

  async #realUnsubscribe(service, device, target) {
    const res = await SessionBus.call('channelUnsubscribe', service, device, target)
    // Бэк после channelLeave сбрасывает shares устройства — зеркало следом.
    if (res && res.ok && target === 'render') this.#setShares(service, device, null)
    return res
  }

  async #fillFromSnapshot(service, device) {
    const res = await SessionBus.call('deviceChannels', service, device)
    if (res && res.ok && res.data) this.#setShares(service, device, res.data.shares ?? null)
  }

  // Примирение: держатель (count > 0), чьего канала нет среди фактических,
  // переподписывается — с повторным seed'ом. Повторные вызовы сериализуются.
  #scheduleReconcile() {
    this.reconcileQueued = true
    if (this.reconciling) return
    this.reconciling = this.#drainReconcile()
  }

  async #drainReconcile() {
    while (this.reconcileQueued) {
      this.reconcileQueued = false
      await this.#reconcileOnce()
    }
    this.reconciling = null
  }

  async #reconcileOnce() {
    if (!SessionBus.api('channels')) return
    const res = await SessionBus.call('channels')
    if (!res || !res.ok || !res.data) return
    const live = new Set((res.data.channels || []).map((c) => ChannelRegistry.key(c.service, c.device, c.target)))
    for (const entry of [...this.refs.values()]) {
      const k = ChannelRegistry.key(entry.service, entry.device, entry.target)
      if (entry.count > 0 && !live.has(k)) await this.#realSubscribe(entry.service, entry.device, entry.target)
    }
  }

  #reset() {
    this.refs.clear()
    this.pendingSeeds.clear()
    this.state.shares = {}
  }

  #setShares(service, device, data) {
    if (data === null || data === undefined) {
      const byDevice = this.state.shares[service]
      if (!byDevice) return
      delete byDevice[device]
      // Пустой сервис из зеркала убираем, чтобы снимки не тащили пустоту.
      if (Object.keys(byDevice).length === 0) delete this.state.shares[service]
      return
    }
    if (!this.state.shares[service]) this.state.shares[service] = {}
    this.state.shares[service][device] = data
  }
}

// Один реестр на дерево потребителей renderer'а: потребители получают его
// явным конструктор-аргументом, по умолчанию — этот общий экземпляр.
let shared = null

export function channelRegistry() {
  if (!shared) shared = new ChannelRegistry()
  return shared
}