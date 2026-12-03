// Жив ли бэкенд. В оболочке он поднят до окна — статус true сразу; в
// browser-режиме он мигает вместе с WebSocket-мостом sidecar'а. Пока бэкенда
// нет, UI показывает понятную заглушку вместо «сломанного» приложения.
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
