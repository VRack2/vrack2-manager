import { BridgeEndpoint } from './bridge-endpoint.js'
import { BridgeClient } from './bridge-client.js'
import { FileDialogs } from './file-dialogs.js'
import { bridgeStatus } from './bridge-status.js'
import { V2Bridge } from './v2-bridge.js'

// Устанавливает window.v2 поверх WS-моста. Делается ДО всего UI: виджеты
// обращаются к window.v2.connections в своём setup, а main.js синхронно
// смотрит window.v2.platform (признака frameless-окна на macOS).
//
// Идемпотентно: HMR в dev пересобирает модули, а сокет и подписки должны
// остаться одни.
export function installV2Bridge() {
  if (typeof window === 'undefined') return null
  if (window.__V2_BRIDGE_CLIENT__) return window.__V2_BRIDGE_CLIENT__

  const endpoint = BridgeEndpoint.resolve()
  const client = new BridgeClient(endpoint)
  window.__V2_BRIDGE_CLIENT__ = client
  window.v2 = new V2Bridge(client, new FileDialogs(), endpoint)

  client.onState((up) => bridgeStatus.setUp(up))
  if (endpoint.available) {
    // Адрес вложен оболочкой → sidecar уже слушает (Tauri ждёт его handshake до
    // создания окна), поэтому старт оптимистичный: статус гаснет только если
    // сокет реально не поднялся. Dev-адрес без оболочки — старт с «не готов».
    bridgeStatus.setUp(endpoint.injected)
    client.connect()
  } else {
    bridgeStatus.setUp(false)
  }
  return client
}

installV2Bridge()
