# INTERFACE.md

Binding rules for the **UI / interface layer** of `v2manager`. Complements `AGENTS.md` (its general code-structure rules apply here too). When a rule below conflicts with a shortcut, follow the rule. When you edit a UI file that violates a rule, fix it in the same change.

## Scope
Covers the renderer UI architecture: panels, layout, routing, state ownership, the session model, and the console. The backend session internals follow `AGENTS.md`; this file defines the **contract** between the renderer and the backend.

> In this repo "main" means the **Node sidecar** (`src/sidecar/`) — the process that
> used to be the Electron main process. The transport between the two is the WS
> bridge (`src/sidecar/bridge/` ↔ `src/renderer/src/bridge/`), not Electron IPC.

## Laws (always true)
1. **Main owns state.** All VRack2/WebSocket state, secrets, and sockets live in `src/sidecar/`. The renderer is a **stateless mirror**: it renders snapshots pushed by main and sends intents back. NEVER keep VRack2 state, secrets, or a socket in the renderer.
2. **One active session.** Main holds exactly **one** live session at a time. Selecting a connection replaces it; leaving the session route closes it.
3. **Progressive panels.** A selection **adds** a panel; it never replaces the whole screen.
4. **Snapshots, not deltas.** Main pushes full snapshots; the renderer replaces its mirror. No patch/delta protocol.
5. **Console is global & non-invasive.** A toggleable overlay, openable from any session view without disturbing the current layout. Its state lives in main.
6. **Navigation is the router.** All navigation goes through `vue-router` (hash history). No manual screen swapping.
7. **Context flows top-down.** Session/service context is passed with `provide`/`inject`, not prop-drilled.

## Rule 1 — Panels, not monolithic views
The UI is composed of **panels** (one self-contained component + its own `.css`). A **view** is a thin composition of panels.
- A panel does one thing (list, detail, nav, form). More than one visual section → split into child panels (`AGENTS.md` Rule 3).
- Views (`src/renderer/src/views/`) are thin: compose panels and wire routing; no heavy markup or logic.
- Bad: `KeysView.vue` holding list + detail + form markup and 200 lines of `<style>`.
- Good: `KeysView.vue` (thin) → `PanelNav.vue` + `KeyDetail.vue` + `KeyFormModal.vue`, each with its own CSS.

## Rule 2 — Progressive layout
Each selection level adds a panel; the left session panel persists for the whole session.
- **L0 — session open:** the left `SessionNav` appears; the content area shows the session home.
- **L1 — list section:** a middle list panel (`PanelNav`) appears.
- **L2 — item selected:** a right detail panel appears.
- A selection MUST add a panel alongside the existing ones, not replace the screen.

## Rule 3 — Main owns state; the renderer mirrors
The renderer never treats its own data as the source of truth.
- It renders **snapshots** from main and **sends intents** (`open`/`close`/`command`); it does not mutate VRack2 state locally.
- All `window.v2.session.*` calls live in exactly one place: `composables/useSession.js`. Components read the returned reactive `state`; they do not call IPC directly.
- Bad: a component calls `window.v2.session.command(...)` and edits its own `ref`.
- Good: a component `inject('session')`, reads `session.state`, and calls `session.command(...)`.

## Rule 4 — Route with vue-router (hash)
All navigation is a route; the session is a route with section children.
- Use `createWebHashHistory()` (required for `file://` in packaged Electron).
- Route map (`[now]` exists, `[roadmap]` planned):
  ```
  /                 -> ConnectionsView      (connections list)     [now]
  /session/:id      -> SessionLayout        (session shell)        [now]
    (index)         -> SessionHomeView      (system info)          [now]
    /keys           -> KeysView             (L1 list + L2 detail)  [roadmap]
    /devices        -> DevicesView                                  [roadmap]
    /structure      -> StructureView                                [roadmap]
    /api            -> ApiView                                      [roadmap]
    /service/:sid   -> ServiceView                                  [now]
  ```
- A view that needs the session reads it via `inject('session')`; it does not re-open the session.

## Rule 5 — Provide/inject for session & service context
- `SessionLayout` calls `useSession(id)` and `provide('session', { state, command })`.
- When a service is selected, a service context is provided so descendants read it without prop-drilling.
- Never pass `session.state` through multiple prop layers — inject it.

## Rule 6 — The console is a global overlay
The console is a non-invasive surface, not a routed view.
- A toggleable overlay (a button opens/closes it) above the current view; it does not change the underlying layout or state.
- Console state (event log, online data, widgets) lives in **main**; the renderer mirrors it. Reopening the console shows the same data.
- Available from any session view; it is not part of the L0/L1/L2 panel chain.

## Contract — renderer ↔ main

### Data flow
```
renderer intent            main (source of truth)             renderer mirror
  session.open(id)   -->   SessionManager.open(id)    -->  push('status', snapshot)  -->  state (reactive)
  session.command()  -->   VrackSession.command()      -->  { ok, data }             -->  (view renders)
  session.close()    -->   SessionManager.close()      -->  (disconnect)
  (lifecycle/error)     -->  push('status', snapshot)  -->  state (reactive)
```

### Bridge surface (`V2Bridge` → `window.v2`)
```
window.v2.connections = { list, add, update, remove, test, import, export }   // existing
window.v2.session = {
  open(id)             -> { ok, data: snapshot }   // replaces the active session
  close()              -> { ok }
  command(cmd, payload)-> { ok, data } | { ok:false, error }
  on(cb)               // main -> renderer: { event:'status', payload:snapshot }; returns off()
}
```

### Snapshot shape
```
{ id, status, level, clientId, systemInfo, services, error }
status:   'idle' | 'connecting' | 'connected' | 'error' | 'closed'
services: map keyed by service id (serviceUpdateList + manager.service)
```

### Main session classes
- `VrackSession` — one live connection: `open()`, `close()`, `command(cmd, payload)`, `snapshot()`.
- `SessionManager` — the **single** active session: `open(id)` (close previous → resolve conn from store → open new), `close()`, `command(cmd, payload)`.

## File map
```
src/sidecar/
  connections-store.js         # connection CRUD (now)
  vrack-bridge.js              # one-shot testConnection (now)
  session/vrack-session.js     # class VrackSession
  session/session-manager.js   # class SessionManager (single active session)
  bridge/bridge-server.js      # WS transport: requests/responses + event push
  routes/session-routes.js     # session:* methods (was ipc.js)
  routes/connections-routes.js # connections:* methods
  index.js                     # assembles stores/session/mcp and the bridge
src/renderer/src/bridge/       # window.v2 over the bridge (connections + session)
src/renderer/src/
  main.js                      # app + router
  App.vue                      # app shell (topbar) + <router-view>
  router/index.js              # hash router + route map
  composables/useSession.js    # the ONLY renderer entry to window.v2.session
  views/ConnectionsView.vue    # / : wraps ConnectionManager, navigates on open
  views/SessionHomeView.vue    # /session/:id (index)
  views/KeysView.vue, ...      # roadmap section views
  components/ConnectionManager.vue            # list + CRUD (emits 'open')
  components/Session/SessionLayout.vue        # shell: SessionNav + content router-view
  components/Session/SessionNav.vue           # L0 left panel (status + services + nav)
  components/Session/PanelNav.vue             # L1 reusable list panel (roadmap)
  components/Session/ConsoleOverlay.vue       # global console overlay (roadmap)
  styles/style.css             # app tokens/layout (now)
  styles/session.css           # session layout/panels
```

## Definitions
- **Panel** — one self-contained component + its own CSS (list, detail, nav, form).
- **View** — a thin route component that composes panels.
- **Session** — one live VRack2 connection, owned by main.
- **Snapshot** — the full serializable session state pushed by main.
- **Mirror** — the renderer's reactive copy of a snapshot (`useSession` `state`).
- **PanelNav** — the reusable middle list panel (L1).
- **Session facade** — `{ state, command }` from `useSession`, provided to descendants.

## Checklists
### Adding a panel or view
- [ ] One panel = one component + one `.css` file (no big `<style>` block).
- [ ] The view is thin: composes panels and wires routing only.
- [ ] Reads session data via `inject('session')`, never via direct IPC.
- [ ] Selecting an item adds a panel (L2); it does not replace the screen.
- [ ] New route added to `router/index.js` (hash history).

### Adding a bridge command
- [ ] Route in the matching class under `src/sidecar/routes/`; the logic lives in a backend class (not inline).
- [ ] Exposed as a method on `V2Bridge` (`src/renderer/src/bridge/v2-bridge.js`) with the same name and args.
- [ ] Called only from `useSession.js` (session) or the owning component (connections).
- [ ] Secrets/keys never cross into the renderer.

### Touching the console
- [ ] Console state stays in main; the renderer only mirrors it.
- [ ] It is an overlay: opening/closing it does not change the current view's state or layout.

