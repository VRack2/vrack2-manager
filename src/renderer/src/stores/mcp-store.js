import { reactive } from 'vue'

// Reactive-зеркало встроенного MCP-сервера: статус, настройки и журнал обмена.
// Источник истины — main-процесс (window.v2.mcp); изменения статусов и новые
// записи журнала приходят push-ем 'mcp:event'.
export const MAX_JOURNAL = 500

function api() {
  return typeof window !== 'undefined' && window.v2 && window.v2.mcp ? window.v2.mcp : null
}

export class McpStore {
  constructor() {
    this.state = reactive({
      status: { running: false, port: 4405, host: '127.0.0.1', tokenProtected: false, endpoint: '', error: null },
      settings: { enabled: false, port: 4405, host: '127.0.0.1', token: '' },
      journal: [],
      loaded: false,
      error: null,
    })
    this.off = null
  }

  attach() {
    const a = api()
    if (!a) return
    this.off = a.on((msg) => {
      if (!msg) return
      if (msg.event === 'journal' && msg.payload) {
        this.state.journal.unshift(msg.payload)
        if (this.state.journal.length > MAX_JOURNAL) this.state.journal.length = MAX_JOURNAL
      } else if (msg.event === 'status' && msg.payload) {
        this.state.status = msg.payload
      }
    })
  }

  detach() {
    if (this.off) {
      this.off()
      this.off = null
    }
  }

  async load() {
    const a = api()
    if (!a) return
    const [status, settings, log] = await Promise.all([a.status(), a.settings(), a.log()])
    if (status && status.ok) this.state.status = status.data
    if (settings && settings.ok) this.state.settings = settings.data
    if (log && log.ok) this.state.journal = log.data
    this.state.loaded = true
  }

  // Тумблер «Включить/Выключить» — сохранение настроек с новым enabled;
  // main сам стартует/останавливает сервер. Настройки перечитываются из main
  // (могли измениться во вкладке «Настройки» пока страница открыта).
  async setEnabled(on) {
    const a = api()
    if (!a) return { ok: false, error: 'MCP недоступен' }
    const cur = await a.settings()
    return this.saveSettings({ ...(cur && cur.ok ? cur.data : this.state.settings), enabled: on })
  }

  async saveSettings(next) {
    const a = api()
    if (!a) return { ok: false, error: 'MCP недоступен' }
    const res = await a.saveSettings(next)
    if (res && res.ok) {
      // Нормализованное значение живёт в main — перечитываем его, а не локальный spread.
      const s = await a.settings()
      if (s && s.ok) this.state.settings = s.data
      this.state.status = res.data
      this.state.error = null
    } else if (res) {
      this.state.error = res.error
    }
    return res
  }

  async clearJournal() {
    const a = api()
    if (!a) return
    const res = await a.logClear()
    if (res && res.ok) this.state.journal = []
    return res
  }
}
