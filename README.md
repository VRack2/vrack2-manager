# VRack2 Manager

Desktop app for [VRack2](https://github.com/VRack2/vrack2-service): connections and
keys, sessions, services and devices, console, journal, built-in MCP server.

**Download the latest release from the [releases page](../../releases/latest).**

| Service info | Service journal |
| --- | --- |
| ![Service info](docs/screenshots/service-info.png) | ![Service journal](docs/screenshots/service-journal.png) |

| Service structure | API catalog |
| --- | --- |
| ![Service structure](docs/screenshots/service-structure.png) | ![API catalog](docs/screenshots/session-api.png) |

## Development

Requires Node.js 20+ and Rust (stable channel).

```bash
npm install
npm run app:dev     # run the app in dev mode
```

Developing in a plain browser (no shell, backend is the dev-sidecar):

```bash
npm run dev:sidecar # in one terminal
npm run dev         # in another
```

then open <http://127.0.0.1:1420/?bridge=ws://127.0.0.1:4410/bridge&bridgeToken=dev>

## Commands

| command | what it does |
| --- | --- |
| `npm run app:dev` | run the app in dev mode (vite + Rust shell) |
| `npm run app:build` | production `.app`/installer build (`tauri build`) |
| `npm test` | renderer and sidecar tests (vitest) |
| `cargo test` | Rust crate tests |
| `cargo clippy --workspace --all-targets` | Rust linter |
| `npm run build` | renderer only, into `dist/renderer` |
| `npm run icons` | regenerate icons from `build/icon.png` |
