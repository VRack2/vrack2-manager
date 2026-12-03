// session:* — прокси активной VRack2-сессии (одна на всё приложение).
// Методы и аргументы совпадают с бывшим IPC: renderer вызывает их через мост
// без изменений, ответы — конверты Result из SessionManager/VrackSession.
export class SessionRoutes {
  constructor(sessionManager) {
    this.session = sessionManager
  }

  register(routes) {
    routes.register('session:open', (id) => this.session.open(id))
    routes.register('session:sync', () => this.session.sync())
    routes.register('session:close', () => this.session.close())
    routes.register('session:command', (cmd, payload) => this.session.command(cmd, payload))
    // Каналы устройств (события & данные): подписки + снимок для «поздних» панелей.
    routes.register('session:channel-subscribe', (service, device, target) =>
      this.session.channelSubscribe(service, device, target)
    )
    routes.register('session:channel-unsubscribe', (service, device, target) =>
      this.session.channelUnsubscribe(service, device, target)
    )
    routes.register('session:device-channels', (service, device) =>
      this.session.deviceChannels(service, device)
    )
    routes.register('session:channels', () => this.session.channels())
  }
}
