import { Result } from '../session/result.js'

// app:info — версия/платформа для renderer'а (в Electron это давал preload)
// и список методов моста для диагностики подключения.
export class AppRoutes {
  constructor({ info, bridge }) {
    this.info = info
    this.bridge = bridge
  }

  register(routes) {
    routes.register('app:info', () =>
      Result.ok({
        ...this.info.snapshot(),
        pid: process.pid,
        bridge: this.bridge.address(),
        methods: routes.names()
      })
    )
  }
}
