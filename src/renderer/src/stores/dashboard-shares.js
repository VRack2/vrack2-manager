import { channelRegistry } from './channel-registry.js'

// Live-shares дашборда: подписка на render-каналы упомянутых устройств через
// реестр каналов (ChannelRegistry.acquire/release — реф-счёт, чтобы снятие
// одного потребителя не рвало канал другим), зеркало shares — из реестра
// (push 'deviceShares' и снимки внутри реестра), чтение — value(deviceId,
// path) по dot-пути (числа индексируют массивы: 'tracks.0.title').
// Существование path не гарантировано: отсутствующий путь — «нет данных»
// (null), не ошибка. dispose() отпускает все каналы и отцепляется.
export class DashboardShares {
  constructor(service, registry = channelRegistry()) {
    this.service = service
    this.registry = registry
    this.joined = new Set()
  }

  // Реестр общий для сессии: подключаем его поток и берём каналы блоков.
  attach() {
    this.registry.attach()
  }

  detach() {
    // Реестр живёт дальше — он общий; этот потребитель просто отцеплен.
  }

  // Подписка на render-канал устройства; повторный id игнорируется.
  async join(deviceIds) {
    for (const id of new Set(deviceIds || [])) {
      if (this.joined.has(id)) continue
      const res = await this.registry.acquire(this.service, id, 'render')
      if (res && res.ok) this.joined.add(id)
    }
  }

  async leave(deviceId) {
    if (!this.joined.has(deviceId)) return
    this.joined.delete(deviceId)
    await this.registry.release(this.service, deviceId, 'render')
  }

  // Live-значение shares[path]; null — устройства нет, пути нет или канал молчит.
  value(deviceId, path) {
    const shares = this.registry.sharesFor(this.service, deviceId)
    if (!shares || typeof path !== 'string' || !path) return null
    let current = shares
    for (const part of path.split('.')) {
      if (current === null || current === undefined) return null
      current = current[part]
    }
    return current === undefined ? null : current
  }

  // Отпустить все каналы, отцепиться; зеркало общее — остаётся у реестра.
  async dispose() {
    const ids = [...this.joined]
    this.joined.clear()
    await Promise.all(ids.map((id) => this.registry.release(this.service, id, 'render')))
    this.detach()
  }
}