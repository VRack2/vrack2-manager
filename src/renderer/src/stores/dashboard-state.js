import { reactive } from 'vue'
import { SessionBus } from './session-bus.js'

// Состояние дашборда сервиса (команда `serviceDashboard`, master-level — работает
// и для остановленных сервисов). Ветвление ТОЛЬКО от hasDashboard, не от valid:
// !hasDashboard → 'empty' (файла нет — это не ошибка); hasDashboard && !valid →
// 'invalid' (неквалифицированный файл — данные, отдаём problems/warnings,
// dashboard null); иначе → 'ready' (рендерим dashboard как есть). Ошибки
// транспорта → 'error' с текстом, без reject. Успешная загрузка кэшируется на
// один сервис; reload сбрасывает кэш и перезапрашивает.
export class DashboardState {
  constructor() {
    this.state = reactive({
      status: 'empty',
      dashboard: null,
      problems: [],
      warnings: [],
      dashboardPath: null,
      error: null,
    })
    this.loadedService = null
  }

  async load(service) {
    if (this.loadedService === service) return this.state
    const res = await SessionBus.call('command', 'serviceDashboard', { service })
    if (!res) return this.#fail('Сессия недоступна')
    if (!res.ok) return this.#fail((res && res.error) || 'serviceDashboard failed')
    this.#apply(res.data || {}, service)
    return this.state
  }

  // Явный сброс кэша: перезапрос даже для уже загруженного сервиса.
  async reload(service) {
    this.loadedService = null
    return this.load(service)
  }

  #fail(message) {
    // Ошибка не кэшируется — следующий load повторит запрос.
    this.#set('error', { error: message })
    return this.state
  }

  #apply(data, service) {
    const problems = Array.isArray(data.problems) ? data.problems : []
    const warnings = Array.isArray(data.warnings) ? data.warnings : []
    const dashboardPath = typeof data.dashboardPath === 'string' ? data.dashboardPath : null
    this.loadedService = service
    if (!data.hasDashboard) this.#set('empty', { problems, warnings, dashboardPath })
    else if (!data.valid) this.#set('invalid', { problems, warnings, dashboardPath })
    else this.#set('ready', { dashboard: data.dashboard ?? null, problems, warnings, dashboardPath })
  }

  #set(status, { dashboard = null, problems = [], warnings = [], dashboardPath = null, error = null } = {}) {
    this.state.status = status
    this.state.dashboard = dashboard
    this.state.problems = problems
    this.state.warnings = warnings
    this.state.dashboardPath = dashboardPath
    this.state.error = error
  }
}