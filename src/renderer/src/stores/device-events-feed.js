import { SessionEventFeed } from './session-event-feed.js'
import { SessionBus } from './session-bus.js'

// Reactive-стор вкладки «События & Данные» одного устройства:
// лента событий (cap 100), shares (данные render-канала) и активные каналы.
// Подписки создаются через main (WebSocket только там), события приходят
// push-ом 'deviceEvent'/'deviceShares'; снимок device-channels восстанавливает
// состояние после перезагрузки панели (Ctrl+R).
export const MAX_EVENTS = 100

export class DeviceEventsFeed extends SessionEventFeed {
  constructor(service, device) {
    super(MAX_EVENTS)
    this.service = service
    this.device = device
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
  async pull() {
    if (!SessionBus.api('deviceChannels')) return
    const res = await SessionBus.call('deviceChannels', this.service, this.device)
    if (res && res.ok && res.data) {
      this.state.targets = res.data.targets || []
      this.state.shares = res.data.shares ?? null
    }
    this.state.ready = true
  }

  async setChannel(target, on) {
    if (!SessionBus.api('channelSubscribe')) return
    const res = on
      ? await SessionBus.call('channelSubscribe', this.service, this.device, target)
      : await SessionBus.call('channelUnsubscribe', this.service, this.device, target)
    if (!res || !res.ok) {
      this.state.error = (res && res.error) || 'Канал недоступен'
      return
    }
    this.state.error = null
    const i = this.state.targets.indexOf(target)
    if (on && i < 0) this.state.targets.push(target)
    if (!on && i >= 0) this.state.targets.splice(i, 1)
    if (!on && target === 'render') this.state.shares = null
  }

  reset() {
    super.reset()
    this.state.shares = null
    this.state.targets = []
  }
}
