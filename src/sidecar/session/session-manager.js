import { VrackSession } from './vrack-session.js'
import { Result } from './result.js'

const NO_SESSION = 'Нет активной сессии'

// Держит ОДНУ активную сессию на всё приложение.
// Выбор подключения закрывает текущую и открывает новую.
// `events` — EventBus: статусы и канал manager.service уходят renderer'у
// по каналу 'session:event' (через WS-мост).
export class SessionManager {
  constructor(store, events) {
    this.store = store
    this.events = events
    this.current = null
  }

  _push(event, payload) {
    this.events.send('session:event', { event, payload })
  }

  // Guard «нет активной сессии» для всех проксирующих методов.
  _withSession(fn) {
    if (!this.current) return Result.fail(NO_SESSION)
    return fn(this.current)
  }

  async open(id) {
    if (this.current) await this.close()
    const conn = this.store.get(id)
    if (!conn) return Result.fail('Подключение не найдено: ' + id)
    this.current = new VrackSession(conn, (event, payload) => this._push(event, payload))
    try {
      await this.current.open()
      return Result.ok(this.current.snapshot())
    } catch (e) {
      this.current = null
      return Result.err(e)
    }
  }

  async close() {
    const current = this.current
    this.current = null
    if (current) await current.close()
    return { ok: true }
  }

  // Снимок текущей сессии для «поздних» подписчиков renderer'а:
  // события летят в окно, но Store монтируется позже открытия сессии.
  sync() {
    return this._withSession((s) => Result.ok(s.snapshot()))
  }

  async command(cmd, payload) {
    return this._withSession((s) => s.command(cmd, payload))
  }

  async channelSubscribe(service, device, target) {
    return this._withSession((s) => s.channelSubscribe(service, device, target))
  }

  async channelUnsubscribe(service, device, target) {
    return this._withSession((s) => s.channelUnsubscribe(service, device, target))
  }

  deviceChannels(service, device) {
    return this._withSession((s) => s.deviceChannelsSnapshot(service, device))
  }

  channels() {
    return this._withSession((s) => s.channelsSnapshot())
  }
}
