// Endpoint моста: откуда renderer берёт адрес WS-моста sidecar'а.
//
// 1. window.__V2_BRIDGE__ — его вкладывает Tauri (initialization script) сразу
//    после handshake, поэтому адрес известен синхронно, до монтирования Vue;
// 2. ?bridge=ws://…&bridgeToken=… — отладка в обычном браузере;
// 3. dev-дефолт (npm run dev:sidecar слушает 4410 с токеном dev) — для
//    `npm run dev` без оболочки.
const DEV_ENDPOINT = { url: 'ws://127.0.0.1:4410/bridge', token: 'dev' }

function fromGlobal() {
  const injected = typeof window !== 'undefined' ? window.__V2_BRIDGE__ : null
  // url может быть пустым: в оболочке Tauri моста-сокета больше нет, но
  // platform/version из injection-скрипта всё равно нужны renderer'у.
  if (!injected || typeof injected !== 'object') return null
  return { url: String(injected.url || ''), token: String(injected.token || ''), platform: injected.platform || '', version: injected.version || '' }
}

function fromQuery(search) {
  if (!search) return null
  const params = new URLSearchParams(search)
  const url = params.get('bridge')
  if (!url) return null
  return { url, token: params.get('bridgeToken') || '', platform: '', version: '' }
}

export class BridgeEndpoint {
  static resolve(
    dev = typeof import.meta !== 'undefined' && !!import.meta.env && !!import.meta.env.DEV,
    search = typeof window !== 'undefined' && window.location ? window.location.search : ''
  ) {
    const injected = fromGlobal()
    const source = injected || fromQuery(search) || (dev ? { ...DEV_ENDPOINT } : null)
    if (!source) return new BridgeEndpoint({ url: '', token: '', platform: '', version: '' })
    return new BridgeEndpoint({ ...source, injected: !!injected })
  }

  constructor({ url, token, platform, version, injected }) {
    this.url = url || ''
    this.token = token || ''
    this.platform = platform || ''
    this.version = version || ''
    // true — адрес вложен Tauri (оболочка уже подняла sidecar и дождалась
    // handshake); false — адрес выдуман dev-настройками, подключаться ещё не к чему.
    this.injected = !!injected
  }

  // Порт 0 означает «sidecar не поднялся» — адрес невалиден, мост недоступен.
  get available() {
    return !!this.url && !/:0\/bridge$/.test(this.url)
  }

  get connectUrl() {
    if (!this.available) return ''
    return this.token ? `${this.url}?token=${encodeURIComponent(this.token)}` : this.url
  }
}
