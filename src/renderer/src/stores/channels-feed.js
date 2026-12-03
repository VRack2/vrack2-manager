import { SessionEventFeed } from './session-event-feed.js'
import { SessionBus } from './session-bus.js'

// Reactive-стор «Рабочих каналов» консоли (renderer-аналог Subscribes из
// vrack2-manager): список активных подписок сессии, shares всех устройств и
// общая лента событий этих каналов. Подписки живут в main (WebSocket только
// там); стор зеркалирует push-ы 'deviceEvent'/'deviceShares'/'channelsChanged',
// снимок session.channels() восстанавливает состояние при позднем заходе.
export const MAX_EVENTS = 300

export class ChannelsFeed extends SessionEventFeed {
  constructor() {
    super(MAX_EVENTS)
  }

  extraState() {
    return { channels: [], shares: {} }
  }

  eventFields(p) {
    return { service: p.service, device: p.device, target: p.target }
  }

  onDeviceShares(p) {
    this.setShares(p.service, p.device, p.data ?? null)
  }

  setShares(service, device, data) {
    if (data === null) {
      if (this.state.shares[service]) delete this.state.shares[service][device]
      return
    }
    if (!this.state.shares[service]) this.state.shares[service] = {}
    this.state.shares[service][device] = data
  }

  async pull() {
    if (!SessionBus.api('channels')) return
    const res = await SessionBus.call('channels')
    if (res && res.ok && res.data) {
      this.state.channels = res.data.channels || []
      this.state.shares = res.data.shares || {}
      this.state.error = null
    }
    this.state.ready = true
  }

  async unsubscribe(service, device, target) {
    if (!SessionBus.api('channelUnsubscribe')) return
    const res = await SessionBus.call('channelUnsubscribe', service, device, target)
    if (!res || !res.ok) this.state.error = (res && res.error) || 'Канал недоступен'
    else this.state.error = null
    // Удаление/обновление списка приходят push-ом 'channelsChanged'.
  }

  reset() {
    super.reset()
    this.state.channels = []
    this.state.shares = {}
  }
}
