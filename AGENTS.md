# AGENTS.md

Binding rules for AI agents (and humans) writing code in this repository.
These are hard constraints. When a rule conflicts with a shortcut, follow the rule.
When you edit a file that violates a rule, bring it into compliance as part of the same change.

## Stack & layout
- Vue 3 SFC (`<script setup>`) built by plain `vite`, hosted by **Tauri 2** (Rust shell + system webview), backend in a **Node sidecar**.
- `src-tauri/` — Rust shell: spawns the sidecar, waits for its handshake, creates the window with the bridge endpoint injected, native file dialogs, kills the sidecar on exit.
- `src/sidecar/` — the backend process (Node, no Electron): WS bridge, route classes, connection store, SessionManager, VRack2 bridge, MCP server.
- `src/renderer/src/` — UI: Vue widgets, styles, entry (`main.js`); `src/renderer/src/bridge/` — the `window.v2` shim over the bridge.
- Secrets/keys and all VRack2/WebSocket I/O live in `src/sidecar/`. The renderer only talks to it through `window.v2` (one WebSocket, `127.0.0.1`, token-guarded).
- Contract between the two: `ipcMain.handle` names are kept verbatim as bridge route names (`session:open`, `connections:add`, …) with the same positional arguments, and every reply is the same `Result` envelope. Never invent a second naming scheme.

## Running the app (dev)
- `npm run app:dev` — Tauri dev: starts vite (`:1420`) via `beforeDevCommand`, then the shell spawns the sidecar from `src/sidecar/index.js` (dev) and injects `window.__V2_BRIDGE__` (url + one-time token) before the page loads. Rust does not need env tweaks.
- Browser dev without the shell: `npm run dev:sidecar` (fixed `:4410`, token `dev`) + `npm run dev`, then open `http://127.0.0.1:1420/?bridge=ws://127.0.0.1:4410/bridge&bridgeToken=dev`.
- `npm test` (vitest), `npm run build` (renderer → `dist/renderer`), `npm run build:sidecar` (backend → one `dist/sidecar/index.js` for app resources).
- Sidecar stdout is a machine channel: exactly one `V2-BRIDGE {json}` handshake line. All its logs go to stderr.

## Bridge rules
- `window.v2` is the renderer's only backend surface, installed synchronously by `bridge/install-bridge.js` (first import in `main.js`). No component may open a WebSocket, `fetch` the sidecar or call `window.__TAURI__` directly — add a route and a method on `V2Bridge` instead.
- Backend methods live in a route class per domain (`routes/session-routes.js`, `routes/connections-routes.js`, `routes/mcp-routes.js`, `routes/app-routes.js`); each registers its names on `BridgeRoutes`. `src/sidecar/index.js` only assembles objects.
- Requests never reject in the renderer: timeouts and dropped sockets resolve to `{ ok: false, error }`, exactly like a backend failure, so widgets keep their existing toast/error handling.
- Push channels stay `session:event` and `mcp:event`; anything that pushes uses `EventBus` (never a webview/Tauri event) so the backend stays transport-agnostic and testable.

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
- [ ] A new backend call = a route in the matching route class + a method on `V2Bridge` with the same name/args; a new push = `EventBus` on an existing channel.
