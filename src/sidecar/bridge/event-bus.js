// Единая точка записи событий sidecar → renderer (замена
// `win.webContents.send` из Electron). Каналы те же, что в IPC-версии:
// 'session:event' и 'mcp:event'. Подписчики — WS-клиенты моста (BridgeServer);
// без подписчиков события просто отбрасываются.
export class EventBus {
  constructor() {
    this.sinks = new Set()
  }

  // send(channel, payload) — функция доставки одного клиента. Возвращает
  // функцию отписки, чтобы мост снимал подписку при закрытии сокета.
  attach(send) {
    this.sinks.add(send)
    return () => this.sinks.delete(send)
  }

  send(channel, payload) {
    for (const send of [...this.sinks]) {
      try {
        send(channel, payload)
      } catch {
        /* клиент отвалился — доставит следующий кадр или отпишется сам */
      }
    }
  }
}
