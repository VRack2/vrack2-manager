import { reactive, onMounted, onBeforeUnmount } from 'vue'
import { SessionBus } from '../stores/session-bus.js'

// Единая точка доступа renderer'а к активной сессии.
// `state` — зеркало снапшота main-процесса; `command` — проксирование команд.
export function useSession(id) {
  const state = reactive({
    id: id || null,
    status: 'idle',
    level: null,
    clientId: null,
    systemInfo: null,
    error: null
  })

  function apply(snap) {
    if (!snap) return
    Object.assign(state, snap)
  }

  const bus = new SessionBus((msg) => {
    if (msg && msg.event === 'status') apply(msg.payload)
  })

  onMounted(async () => {
    if (!bus.attach()) return
    // Сессия уже могла быть открыта до навигации (ConnectionsView подключается
    // заранее, чтобы не показывать сессионный UI без связи) — не переподключаемся.
    const existing = await SessionBus.call('sync')
    if (existing && existing.ok && existing.data.id === id && existing.data.status === 'connected') {
      apply(existing.data)
      return
    }
    const res = await SessionBus.call('open', id)
    if (res && res.ok) apply(res.data)
    else if (res && res.error) {
      state.status = 'error'
      state.error = res.error
    }
  })

  onBeforeUnmount(() => {
    bus.detach()
    const close = SessionBus.api('close')
    if (close) close()
  })

  function command(cmd, payload) {
    return window.v2.session.command(cmd, payload)
  }

  return { state, command }
}