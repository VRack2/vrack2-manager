import { ServiceChannel } from './service-channel.js'
import { DeviceChannels } from './device-channels.js'
import { connectVrack } from './vrack-connect.js'
import { Result } from './result.js'

const NO_SESSION = 'Нет активной сессии'

// Одна живая VRack2-связь: connect -> apiKeyAuth -> systemInfo.
// Секреты и WebSocket живут только в main-процессе.
// `push(event, snapshot)` — колбэк, которым сессия шлёт события в renderer.
export class VrackSession {
  constructor(conn, push) {
    this.conn = conn
    this.push = push
    this.status = 'idle'
    this.level = null
    this.clientId = null
    this.systemInfo = null
    this.error = null
    this.remote = null
    this.serviceChannel = null
    this.deviceChannels = null
  }

  async open() {
    this.setStatus('connecting')
    const { remote, systemInfo } = await connectVrack(this.conn, {
      timeout: 10000,
      onError: (e) => {
        this.error = (e && e.message) || String(e)
        this.setStatus('error')
      },
      onRemote: (r) => {
        this.remote = r
      },
      onClose: () => this.setStatus('closed'),
    })
    this.level = remote.level
    this.clientId = remote.clientId
    this.systemInfo = systemInfo
    this.setStatus('connected')
    // Подписка на изменения сервисов (канал manager.service). Ошибка канала
    // не рвёт сессию — об этом отдельное событие renderer'а.
    this.serviceChannel = new ServiceChannel(remote, this.push)
    try {
      await this.serviceChannel.start()
    } catch (e) {
      this.push('serviceError', Result.err(e).error)
    }
    // Подписки на каналы устройств создаются по требованию renderer'а.
    this.deviceChannels = new DeviceChannels(remote, this.push)
  }

  async channelSubscribe(service, device, target) {
    if (!this.deviceChannels) return Result.fail(NO_SESSION)
    return Result.run(() => this.deviceChannels.subscribe(service, device, target))
  }

  async channelUnsubscribe(service, device, target) {
    if (!this.deviceChannels) return Result.fail(NO_SESSION)
    return Result.run(() => this.deviceChannels.unsubscribe(service, device, target))
  }

  // Снимок для «поздних» подписчиков: какие каналы устройства уже активны
  // и какие shares у него есть (иначе панель после Ctrl+R потеряет состояние).
  deviceChannelsSnapshot(service, device) {
    if (!this.deviceChannels) return Result.fail(NO_SESSION)
    return Result.ok({
      targets: this.deviceChannels.targetsFor(service, device),
      shares: this.deviceChannels.sharesFor(service, device),
    })
  }

  // Полный снимок каналов сессии (для «Рабочих каналов» консоли): все
  // подписки и все shares.
  channelsSnapshot() {
    if (!this.deviceChannels) return Result.fail(NO_SESSION)
    return Result.ok({ channels: this.deviceChannels.list(), shares: this.deviceChannels.shares })
  }

  async command(cmd, payload) {
    if (!this.remote) return Result.fail(NO_SESSION)
    return Result.run(() => this.remote.command(cmd, payload || {}))
  }

  async close() {
    const remote = this.remote
    this.remote = null
    this.serviceChannel = null
    if (this.deviceChannels) this.deviceChannels.clear()
    this.deviceChannels = null
    // Данные прошлой связи не должны переживать закрытие сессии.
    this.systemInfo = null
    try {
      if (remote) remote.disconnect()
    } catch {
      /* ignore */
    }
    this.setStatus('closed')
  }

  snapshot() {
    return {
      id: this.conn.id,
      status: this.status,
      level: this.level,
      clientId: this.clientId,
      systemInfo: this.systemInfo,
      services: this.serviceChannel ? this.serviceChannel.services : null,
      error: this.error
    }
  }

  setStatus(status) {
    this.status = status
    this.push('status', this.snapshot())
  }
}
