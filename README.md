# VRack2 Manager (Tauri 2)

Менеджер подключений VRack2: тот же Vue-интерфейс и тот же backend-код, что и в
Electron-версии (`../v2manager`), но вместо Electron — **Tauri 2** (Rust-оболочка +
системный webview) и **Node-sidecar** вместо main-процесса.

- окно и всё нативное — Rust (`src-tauri/`), ~10 МБ вместо ~200 МБ Electron;
- сессии, каналы устройств, хранилище подключений и MCP-сервер — Node-sidecar
  (`src/sidecar/`), запущенный отдельным процессом;
- renderer (`src/renderer/`) не переписывался: у него по-прежнему есть
  `window.v2.connections / .session / .mcp`, только вместо `ipcRenderer` под ним
  один WebSocket на `127.0.0.1`.

## Архитектура

```
Tauri shell (Rust)          Node sidecar (src/sidecar)          Webview (Vue)
─────────────────           ──────────────────────────          ─────────────
spawn + handshake  ───────► BridgeServer (ws://127.0.0.1:<port>)
  port + token      ──────► … в window.__V2_BRIDGE__  ────────► bridge/install-bridge.js
                                                                    window.v2 (V2Bridge)
native dialogs     ◄─invoke─ bridge_endpoint/save_json_file          │ request(id)
kill on exit       ◄─stdin── «родитель закрыл трубу»                 ▼
                            EventBus ── session:event / mcp:event ──► подписки store'ов
                            SessionManager / VrackSession ── WebSocket ──► VRack2 Master
                            McpServer (express) ◄── внешний MCP-клиент, http://host:port/mcp
```

Канал запросов/ответов:

```
renderer → sidecar: { type: "request", id, method, params: [...] }
sidecar → renderer: { type: "result",  id, result: { ok, data | error } }   // конверт Result
sidecar → renderer: { type: "event",   channel: "session:event", payload }
```

Имена методов и порядок аргументов совпадают с бывшим `ipcMain.handle`
(`session:command`, `connections:add`, `mcp:save-settings`, …), поэтому виджеты
renderer'а не менялись. Диалог выбора файла для импорта/экспорта — нативный
(Tauri `save_json_file` / `open_json_file`), а файл читает и пишет sidecar по
полученному пути.

## Команды

| команда | что делает |
| --- | --- |
| `npm run app:dev` | Tauri dev: поднимает vite (`:1420`) и запускает приложение; Rust сам стартует sidecar из `src/sidecar/index.js` |
| `npm run dev` + `npm run dev:sidecar` | то же в обычном браузере: <http://127.0.0.1:1420/?bridge=ws://127.0.0.1:4410/bridge&bridgeToken=dev> |
| `npm test` | vitest: renderer (happy-dom) + sidecar (node, включая реальный WS-round-trip моста) |
| `npm run build` | renderer → `dist/renderer` |
| `npm run build:sidecar` | backend → один файл `dist/sidecar/index.js` (для ресурсов приложения) |
| `npm run app:build` | `tauri build`: `.app` с встроенным renderer и sidecar в ресурсах |
| `npm run icons` | перегенерировать `src-tauri/icons` из `build/icon.png` |

## Каталоги данных

`AppPaths` выбирает каталог, где уже лежат `connections.json`:

1. `V2_DATA_DIR` (его назначает оболочка — каталог данных Tauri);
2. собственный каталог платформы (`…/vrack2-manager`);
3. унаследованный Electron-каталог (`…/V2 Manager`).

Поэтому переезд с Electron-версии не обнуляет подключения и ключи: старый каталог
подхватывается, а новые записи (при их отсутствии) уходят в каталог Tauri.
Приватные ключи в renderer не попадают — они читаются только в sidecar.

## Продакшн-сборка

`beforeBuildCommand` собирает renderer и бандлит sidecar (`dist/sidecar/index.js`),
который едет в ресурсы приложения (`sidecar/index.js`). Порядок поиска sidecar'а в
`src-tauri/src/sidecar.rs`: `V2_SIDECAR_CMD` → собранный бинарник
`binaries/vrack2-sidecar` → ресурсный `sidecar/index.js` через `node` → исходники
репозитория (dev). Переменные для отладки: `V2_SIDECAR_CMD`, `V2_NODE_BIN`,
`V2_BRIDGE_HOST`, `V2_BRIDGE_PORT`, `V2_BRIDGE_TOKEN`.

Мост слушает ephemeral-порт и пускает только webview этого приложения: проверяется
`Origin` (`tauri://localhost`, `localhost`, `127.0.0.1`) и одноразовый токен,
выданный оболочкой при запуске. Диагностика: `GET http://127.0.0.1:<port>/health`
→ `{ ok, pid, clients, droppedEvents, app }`, где `clients > 0` означает, что
webview подключён.

## Заметки по коду

- `src/sidecar/mcp/mcp-server.js` грузит MCP SDK и express лениво (`import()` с
  литералом) — сборщик sidecar'а при этом остаётся одним файлом
  (`output.codeSplitting: false`).
- `window.v2.platform` нужен синхронно (признак frameless-окна на macOS), поэтому
  платформа приходит из initialization script, а не из асинхронного запроса.
- Пока мост не подключён, `App.vue` показывает `app.fallback` вместо пустых
  панелей; состояние живёт в `bridge/bridge-status.js`.
