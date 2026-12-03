// Жив ли мост до sidecar'а. Пока соединения нет, UI показывает понятную
// заглушку вместо «сломанного» приложения с пустыми панелями; при обрыве
// связи (sidecar упал / перерыв сети WS) заглушка возвращается сама.
export class BridgeStatus {
  constructor() {
    this.up = false
    this.listeners = new Set()
  }

  setUp(up) {
    if (this.up === !!up) return
    this.up = !!up
    for (const cb of [...this.listeners]) cb(this.up)
  }

  // Подписка с немедленным вызовом: подписчик сразу получает текущее состояние.
  watch(cb) {
    this.listeners.add(cb)
    cb(this.up)
    return () => this.listeners.delete(cb)
  }
}

export const bridgeStatus = new BridgeStatus()
