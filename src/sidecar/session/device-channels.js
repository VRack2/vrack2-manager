// Каналы устройства `services.<sid>.devices.<did>.<target>` (terminal/notify/
// event/action/alert/error/render): живые события и данные (shares) устройства.
// Подписки живут здесь (WebSocket только в main), события пересылаются в
// renderer push-ом ('deviceEvent'/'deviceShares'). Паттерн — Subscribes из
// vrack2-manager: render-канал наполняет shares, остальные — ленту событий.
export class DeviceChannels {
  static RENDER_TARGET = 'render'

  constructor(remote, push) {
    this.remote = remote
    this.push = push
    // key -> { service, device, target }: активные channelJoin'ы.
    this.subscriptions = new Map()
    // service -> device -> данные последней render-публикации.
    this.shares = {}
  }

  static key(service, device, target) {
    return `${service}|${device}|${target}`
  }

  static channel(service, device, target) {
    return ['services', service, 'devices', device, target].join('.')
  }

  async subscribe(service, device, target) {
    const k = DeviceChannels.key(service, device, target)
    if (this.subscriptions.has(k)) return
    await this.remote.channelJoin(DeviceChannels.channel(service, device, target), (message) => {
      this.onMessage(service, device, target, message)
    })
    this.subscriptions.set(k, { service, device, target })
    this.push('channelsChanged')
    // Seed the current shares: the server keeps the last rendered state and
    // `serviceDeviceShares` returns it directly (level 1; `serviceShares` is a
    // level-3 direct push and unavailable to manager-level keys).
    if (target === DeviceChannels.RENDER_TARGET) {
      try {
        const seed = await this.remote.command('serviceDeviceShares', { service, device })
        if (seed !== undefined && seed !== null) this.applyShares(service, device, seed)
      } catch {
        /* ignore: live render publications will fill the card anyway */
      }
    }
  }

  async unsubscribe(service, device, target) {
    const k = DeviceChannels.key(service, device, target)
    if (!this.subscriptions.has(k)) return
    this.subscriptions.delete(k)
    this.push('channelsChanged')
    try {
      await this.remote.channelLeave(DeviceChannels.channel(service, device, target))
    } catch {
      /* ignore: the channel is gone from our map anyway */
    }
    if (target === DeviceChannels.RENDER_TARGET) this.dropShares(service, device)
  }

  onMessage(service, device, target, message) {
    const data = (message && message.data) || {}
    if (target === DeviceChannels.RENDER_TARGET) {
      // Server broadcasts render as RAW shares (Service.serviceRender:
      // broadcast(channel, device.shares)) — payload IS the data, unlike
      // event channels which wrap it as { message, trace }.
      this.applyShares(service, device, data)
      return
    }
    this.push('deviceEvent', {
      service,
      device,
      target,
      message: data.message ?? '',
      trace: data.trace ?? null,
      timestamp: Date.now(),
    })
  }

  applyShares(service, device, data) {
    if (!this.shares[service]) this.shares[service] = {}
    this.shares[service][device] = data ?? null
    this.push('deviceShares', { service, device, data: this.shares[service][device] })
  }

  /** Целевые каналы устройства, на которые мы подписаны сейчас. */
  targetsFor(service, device) {
    const list = []
    for (const sub of this.subscriptions.values()) {
      if (sub.service === service && sub.device === device) list.push(sub.target)
    }
    return list
  }

  /** Все активные подписки сессии — [{ service, device, target }]. */
  list() {
    return Array.from(this.subscriptions.values(), ({ service, device, target }) => ({ service, device, target }))
  }

  sharesFor(service, device) {
    return (this.shares[service] && this.shares[service][device]) ?? null
  }

  dropShares(service, device) {
    if (this.shares[service]) delete this.shares[service][device]
  }

  /** Все подписки рвутся вместе с сессией. */
  clear() {
    this.subscriptions.clear()
    this.shares = {}
  }
}
