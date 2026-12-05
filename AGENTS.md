# AGENTS.md

Binding rules for AI agents (and humans) writing code in this repository.
These are hard constraints. When a rule conflicts with a shortcut, follow the rule.
When you edit a file that violates a rule, bring it into compliance as part of the same change.

## Stack & layout
- Vue 3 SFC (`<script setup>`) built by plain `vite`, hosted by **Tauri 2** (Rust shell + system webview), backend is **pure Rust** in workspace crates.
- `crates/vrack2-protocol|store|session|mcp` — the backend: crypto + WS protocol + VRack2 client, connections store + app paths, session state machine + events, built-in MCP server. One crate, one domain; each file one entity.
- `src-tauri/` — Rust shell: manages `Backend` (store + SessionManager + McpServer) via `app.manage`, exposes Tauri commands per domain (`commands_app.rs`, `commands_connections.rs`, `commands_session.rs`, `commands_mcp.rs`), native file dialogs, `TauriEventSink` → `app.emit`.
- `src/sidecar/` — the old Node backend, now **dev-only** (browser mode): WS bridge, route classes, stores, MCP. Not bundled and not spawned by the app anymore; `npm run dev:sidecar` still runs it for `npm run dev`.
- `src/renderer/src/` — UI: Vue widgets, styles, entry (`main.js`); `src/renderer/src/bridge/` — the `window.v2` shim. In the shell it rides Tauri `invoke` + `event.listen` (`InvokeTransport`); in browser mode it falls back to the sidecar WebSocket (`BridgeClient`).
- Secrets/keys and all VRack2/WebSocket I/O live in the Rust crates. The renderer only talks to the backend through `window.v2`.
- Contract: `ipcMain.handle` names are kept verbatim as route/command names (`session:open`, `connections:add`, …) with the same positional arguments, and every reply is the same `Result` envelope. Tauri command names are the same with `:`/`-` → `_`. Never invent a second naming scheme.

## Running the app (dev)
- `npm run app:dev` — Tauri dev: starts vite (`:1420`) via `beforeDevCommand`, then the shell builds `Backend`, autostarts the MCP server if `mcp.json` says so, and creates the window. No sidecar, no env tweaks.
- Browser dev without the shell: `npm run dev:sidecar` (fixed `:4410`, token `dev`) + `npm run dev`, then open `http://127.0.0.1:1420/?bridge=ws://127.0.0.1:4410/bridge&bridgeToken=dev`.
- `npm test` (vitest: renderer + sidecar unit tests), `cargo test` (workspace crates), `cargo clippy --workspace --all-targets`, `npm run build` (renderer → `dist/renderer`).
- UI feedback loop (agents): the dev binary embeds `tauri-plugin-webdriver-automation` (debug-only) — a WebDriver-style HTTP server on `127.0.0.1:{port}`, port announced on stdout as `[webdriver] listening on port N`. `POST /screenshot {}` → `{data: base64 PNG}`, `POST /element/find {using,value}` (css/xpath), `POST /element/click {selector,index}`, `POST /script/execute {script}` — click/navigate (`location.hash='#/session/<id>/service/<sid>/<section>'`) and screenshot without macOS permissions. An occluded webview keeps the reveal fade at `opacity:0`; force `document.documentElement.style.opacity='1'` via `/script/execute` before capturing. `/screenshot` is NOT a screen grab: it re-renders the DOM through an SVG `foreignObject`, so `<canvas>` bitmaps (all charts) come out blank/collapsed there — capture chart pixels with `/script/execute` → `canvas.toDataURL('image/png')`, and treat `/screenshot` as layout/text only. `/screenshot` is NOT a screen grab: it re-renders the DOM through an SVG `foreignObject`, so `<canvas>` bitmaps (all charts) come out blank/collapsed there — capture chart pixels with `/script/execute` → `canvas.toDataURL('image/png')`, and treat `/screenshot` as layout/text only.
- Rust live tests need a running platform master on `:4044` and env vars `VRACK2_URL`, `VRACK2_KEY`, `VRACK2_LEGACY_KEY`, `VRACK2_LEGACY_PRIVATE`; run with `cargo test --include-ignored`.

## Bridge rules
- `window.v2` is the renderer's only backend surface, installed synchronously by `bridge/install-bridge.js` (first import in `main.js`). No component may open a WebSocket, `fetch` or call `window.__TAURI__` directly — add a Tauri command and a method on `V2Bridge` instead.
- Shell commands live in a `commands_<domain>.rs` per domain and return `Result<Value, String>` where the `Err` is technical only — the business answer is always the `Result` envelope `{ ok, data | error, code? }`. The browser-mode sidecar keeps route classes per domain in `src/sidecar/routes/`.
- Requests never reject in the renderer: timeouts and dropped sockets resolve to `{ ok: false, error }`, exactly like a backend failure, so widgets keep their existing toast/error handling.
- Push channels stay `session:event` and `mcp:event`; the Rust side pushes through the `EventSink` trait (`TauriEventSink` in the shell), the sidecar uses `EventBus` — never call `app.emit` from a crate so the backend stays transport-agnostic and testable.

## Rule 1 — One file, one entity
A file contains exactly one primary entity: one class, one widget (component), or one cohesive module.

- The file name MUST equal the entity name. If you cannot name the file with a single noun, it holds more than one entity — split it.
- Never combine unrelated things in one file (two components, or a component plus an unrelated helper).
- Each shared helper gets its own file.

Bad: `utils.js` mixing `formatBytes()`, `parseDate()`, `retry()` and a `Store` class.
Good: `connections-store.js` (the store) and `format.js` (formatters) as separate files.

## Rule 2 — Prefer OOP
Group functions that operate on the same data or model the same thing into a class with methods, not a bag of standalone functions.

- If a file accumulates several functions that read/write shared state, refactor them into a class.
- One responsibility per class. If a class does two unrelated jobs, split it into two classes (and, per Rule 1, usually two files).
- Export one primary entity per file. A small pure helper may live in the same file only if it is used solely by that class; otherwise give it its own file.

Bad: free functions `loadConnections()`, `addConnection()`, `removeConnection()` all touching a module-level variable.
Good: `class ConnectionsStore { list() {} add() {} update() {} remove() {} import() {} export() {} }` in `connections-store.js`.

## Rule 3 — Keep files small: split into widgets and separate CSS files
A widget does one thing. Never let a single file become a big template + big script + big style.

- Split components: when a component has more than one clear visual section (header, list, item, form, footer) or its template/script gets long, extract each section into its own child widget file. Group related widgets in a folder named after the parent widget.
- Split CSS: do not keep large `<style>` blocks inside SFCs. Put styles in dedicated `.css` files and import them — one CSS file per widget/concern.
  - Global tokens & resets → `src/renderer/src/styles/*.css` (e.g. `tokens.css`, `reset.css`), imported once in `main.js`.
  - Per-widget styles → a `.css` file next to the widget, imported by that widget.
- Since styles are no longer `scoped`, namespace widget classes (prefix with the widget name, e.g. `.conn-list__item`) to avoid collisions.

Bad: `ConnectionManager.vue` with a 300-line template, all the logic, and a 200-line `<style scoped>`.
Good:
```
components/ConnectionManager/
  ConnectionManager.vue      # thin: composes the widgets below
  ConnectionListItem.vue     # one row
  ConnectionFormModal.vue    # add/edit form
  connection-manager.css     # this widget's layout
styles/
  tokens.css                 # CSS custom properties
  reset.css                  # base reset
```

## Checklist (run before finishing any change)
- [ ] Each new/changed file has exactly one entity, and its name matches.
- [ ] Functions with shared state are in a class, not loose functions.
- [ ] No "kitchen-sink" file: large templates are split into widgets, large CSS is in separate files.
- [ ] New CSS lives in a `.css` file (imported), not in an SFC `<style>` block.
- [ ] A new backend call = a Tauri command in the matching `commands_<domain>.rs` + a method on `V2Bridge` with the same name/args (+ the route class in `src/sidecar/routes/` if browser mode must keep it); a new push = `EventSink`/`EventBus` on an existing channel.
