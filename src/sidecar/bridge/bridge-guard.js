// Допуск клиентов WS-моста. Мост слушает 127.0.0.1 и принимает только webview
// этого приложения: Origin — tauri://localhost (macOS/Linux), http://tauri.localhost
// (Windows, WebView2 отдаёт именно такой origin), localhost / 127.0.0.1 / [::1]
// (браузер-дев). Токен — одноразовый, его выдаёт оболочка при запуске sidecar'а
// (V2_BRIDGE_TOKEN). Без токена к random-порту мог бы подключиться любой
// локальный процесс.
const ALLOWED_ORIGIN_RE =
  /^(tauri:\/\/localhost|https?:\/\/(localhost|127\.0\.0\.1|tauri\.localhost|\[::1\])(:\d+)?)$/

export class BridgeGuard {
  constructor(token) {
    this.token = String(token || '')
  }

  allowsOrigin(origin) {
    if (!origin || origin === 'null') return true
    return ALLOWED_ORIGIN_RE.test(String(origin))
  }

  tokenOf(req) {
    const header = String(req.headers['x-v2-token'] || '')
    if (header) return header
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      return url.searchParams.get('token') || ''
    } catch {
      return ''
    }
  }

  // Проверка upgrade-запроса: { ok, reason }.
  check(req) {
    if (!this.allowsOrigin(req.headers.origin)) {
      return { ok: false, reason: 'origin not allowed' }
    }
    if (this.token && this.tokenOf(req) !== this.token) {
      return { ok: false, reason: 'bad token' }
    }
    return { ok: true }
  }
}
