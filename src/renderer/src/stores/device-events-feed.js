import { SessionEventFeed } from './session-event-feed.js'
import { SessionBus } from './session-bus.js'
import { channelRegistry } from './channel-registry.js'

// Reactive-стор вкладки «События & Данные» одного устройства:
// лента событий (cap 100), shares (данные render-канала) и активные каналы.
// Каналы берутся и отпускаются через реестр (ChannelRegistry.acquire/
// release — реф-счёт по ключу, чужой unsubscribe не рвёт наш канал);
// события приходят push-ом 'deviceEvent'/'deviceShares'; снимок
// device-channels восстанавливает состояние после перезагрузки панели
// (Ctrl+R) и заявляет наследованные подписки в реестре (adopt). При unmount
// подписки НЕ снимаются: висящая подписка живёт всё время сессии.
export const MAX_EVENTS = 100

export class DeviceEventsFeed extends SessionEventFeed {
  constructor(service, device, registry = channelRegistry()) {
    super(MAX_EVENTS)
    this.service = service
    this.device = device
    this.registry = registry
    // Каналы, за которые отвечает этот экземпляр: acquire чипом и adopt
    // снимка. Защита от повторного adopt при каждом channelsChanged.
    this.held = new Set()
  }

  extraState() {
    return { shares: null, targets: [] }
  }

  accepts(p) {
    return p.service === this.service && p.device === this.device
  }

  eventFields(p) {
    return { target: p.target }
  }

  onDeviceShares(p) {
    this.state.shares = p.data ?? null
  }

  // «Поздний» заход: каналы и shares уже активны в main — забираем снимок.
  // Каналы из снимка наследуются: реестр их ещё не знает (свежая страница),
  // а бэк держит — заявляем держателя (adopt), чтобы выключение чипа было
  // release'ом, а не фантомным acquire.
  async pull() {
    if (!SessionBus.api('deviceChannels')) return
    const res = await SessionBus.call('deviceChannels', this.service, this.device)
    if (res && res.ok && res.data) {
      this.state.targets = res.data.targets || []
      this.state.shares = res.data.shares ?? null
      const inherited = this.state.targets.filter((t) => !this.held.has(t))
      if (inherited.length) {
        this.registry.adopt(this.service, this.device, inherited)
        for (const t of inherited) this.held.add(t)
      }
    }
    this.state.ready = true
  }

  async setChannel(target, on) {
    const res = on
      ? await this.registry.acquire(this.service, this.device, target)
      : await this.registry.release(this.service, this.device, target)
    if (!res || !res.ok) {
      this.state.error = (res && res.error) || 'Канал недоступен'
      return
    }
    this.state.error = null
    if (on) this.held.add(target)
    else this.held.delete(target)
    const i = this.state.targets.indexOf(target)
    if (on && i < 0) this.state.targets.push(target)
    if (!on && i >= 0) this.state.targets.splice(i, 1)
    if (!on && target === 'render') this.state.shares = null
  }

  reset() {
    super.reset()
    this.state.shares = null
    this.state.targets = []
    // Реестр переживает обрыв сессии и сбрасывает свои рефы сам; этот
    // экземпляр забывает свои держатели — снимок заново заявит их при pull().
    this.held.clear()
  }
}