# VRack2 Manager

Настольное приложение для работы с VRack2: подключения и ключи, сессии, сервисы и
устройства, консоль, журнал, встроенный MCP-сервер. Оболочка — Tauri 2 (Rust +
системный webview), весь бэкенд — тоже Rust; секреты не выходят за пределы Rust-криатов.

| Информация о сервисе | Журнал сервиса |
| --- | --- |
| ![Информация о сервисе](docs/screenshots/service-info.png) | ![Журнал сервиса](docs/screenshots/service-journal.png) |

| Структура сервиса | Каталог API |
| --- | --- |
| ![Структура сервиса](docs/screenshots/service-structure.png) | ![Каталог API](docs/screenshots/session-api.png) |

## Разработка

Нужны Node.js 20+ и Rust (стабильный канал).

```bash
npm install
npm run app:dev     # приложение в dev-режиме
```

Разработка в обычном браузере (без оболочки, бэкенд — dev-sidecar):

```bash
npm run dev:sidecar # в одном терминале
npm run dev         # во втором
```

затем открыть <http://127.0.0.1:1420/?bridge=ws://127.0.0.1:4410/bridge&bridgeToken=dev>

## Команды

| команда | что делает |
| --- | --- |
| `npm run app:dev` | приложение в dev-режиме (vite + Rust-оболочка) |
| `npm run app:build` | production-сборка `.app` / установщика (`tauri build`) |
| `npm test` | тесты renderer и sidecar (vitest) |
| `cargo test` | тесты Rust-криатов |
| `cargo clippy --workspace --all-targets` | линтер Rust |
| `npm run build` | только renderer в `dist/renderer` |
| `npm run icons` | перегенерировать иконки из `build/icon.png` |
