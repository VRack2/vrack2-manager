import { BridgeEndpoint } from './bridge-endpoint.js'
import { BridgeClient } from './bridge-client.js'
import { FileDialogs } from './file-dialogs.js'
import { bridgeStatus } from './bridge-status.js'
import { InvokeTransport } from './invoke-transport.js'
import { V2Bridge } from './v2-bridge.js'

// Устанавливает window.v2. Делается ДО всего UI: виджеты обращаются к
// window.v2.connections в своём setup, а main.js синхронно смотрит
// window.v2.platform (признак frameless-окна на macOS).
//
// Транспорт выбирается по среде: в оболочке Tauri всё обслуживает invoke
// (Rust-бэкенд), WebSocket не поднимается вообще. В браузере (`npm run dev`
// + `npm run dev:sidecar`) остаётся один WS-мост.
//
// Идемпотентно: HMR в dev пересобирает модули, а сокет и подписки должны
// остаться одни.
export function installV2Bridge() {
  if (typeof window === 'undefined') return null
  if (window.__V2_BRIDGE_CLIENT__) return window.__V2_BRIDGE_CLIENT__

  // Адрес и platform/version для window.v2 берутся из одного источника:
  // injection-скрипта оболочки или query-строки browser-режима.
  const endpoint = BridgeEndpoint.resolve()
  const tauri = typeof window !== 'undefined' ? window.__TAURI__ : null
  const shell = !!(tauri && tauri.core && tauri.core.invoke)
  const ws = shell ? null : new BridgeClient(endpoint)
  const transport = new InvokeTransport(tauri, ws)
  window.__V2_BRIDGE_CLIENT__ = transport
  window.v2 = new V2Bridge(transport, new FileDialogs(), endpoint)

  if (shell) {
    // Rust-бэкенд живёт внутри оболочки и поднят до создания окна — мост
    // считается живым сразу, отдельного сокета для проверки не нужно.
    bridgeStatus.setUp(true)
    return transport
  }

  window.__V2_BRIDGE_WS__ = ws
  ws.onState((up) => bridgeStatus.setUp(up))
  // Browser-режим — адрес выдуман dev-настройками или query-строкой,
  // поэтому старт с «не готов»: статус поднимется при реальном подключении.
  bridgeStatus.setUp(false)
  if (endpoint.available) ws.connect()
  return transport
}

installV2Bridge()
