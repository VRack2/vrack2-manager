// Канал 'manager.service': снимок сервисов при старте + точечные обновления
// при любых изменениях (запуск/остановка/ошибки) без опроса командой.
// Паттерн подсмотрен в vrack2-manager (Subscribes/ManagerView).
export class ServiceChannel {
  static CHANNEL = 'manager.service'

  constructor(remote, push) {
    this.remote = remote
    this.push = push
    this.joined = false
    this.services = {}
  }

  applySnapshot(snapshot) {
    this.services = { ...(snapshot || {}) }
    this.push('services', this.services)
  }

  applyUpdate(data) {
    if (data && data.id) this.services[data.id] = { ...this.services[data.id], ...data }
  }

  async start() {
    const snapshot = await this.remote.command('serviceUpdateList', {})
    this.applySnapshot(snapshot)
    await this.remote.channelJoin(ServiceChannel.CHANNEL, (message) => {
      const data = message && message.data
      if (data && data.id) {
        this.applyUpdate(data)
        this.push('service', data)
      }
    })
    this.joined = true
  }
}
