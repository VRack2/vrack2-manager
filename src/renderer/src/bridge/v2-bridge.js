import { FileDialogs } from './file-dialogs.js'

// window.v2 — контракт preload'а Electron, собранный поверх WS-моста: те же
// имена методов и те же аргументы, что были у ipcMain.handle, поэтому виджеты
// renderer'а остались нетронутыми. Ответы — конверты Result, как в Electron.
const EXPORT_FILE = 'vrack2-connections.json'

function detectPlatform() {
  const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : ''
  if (/Mac|iPhone|iPad/.test(ua)) return 'darwin'
  if (/Windows/.test(ua)) return 'win32'
  return 'linux'
}

export class V2Bridge {
  constructor(client, dialogs = new FileDialogs(), endpoint = {}) {
    this.client = client
    this.dialogs = dialogs
    this.platform = endpoint.platform || detectPlatform()
    this.appVersion = endpoint.version || '0.0.0'

    this.connections = {
      list: () => this.call('connections:list'),
      add: (conn) => this.call('connections:add', conn),
      update: (conn) => this.call('connections:update', conn),
      remove: (id) => this.call('connections:remove', id),
      import: () => this.importConnections(),
      export: () => this.exportConnections(),
      test: (conn) => this.call('connections:test', conn)
    }
    this.session = {
      open: (id) => this.call('session:open', id),
      sync: () => this.call('session:sync'),
      close: () => this.call('session:close'),
      command: (cmd, payload) => this.call('session:command', cmd, payload),
      channelSubscribe: (service, device, target) =>
        this.call('session:channel-subscribe', service, device, target),
      channelUnsubscribe: (service, device, target) =>
        this.call('session:channel-unsubscribe', service, device, target),
      deviceChannels: (service, device) => this.call('session:device-channels', service, device),
      channels: () => this.call('session:channels'),
      on: (cb) => this.client.on('session:event', cb)
    }
    this.mcp = {
      status: () => this.call('mcp:status'),
      settings: () => this.call('mcp:settings'),
      start: () => this.call('mcp:start'),
      stop: () => this.call('mcp:stop'),
      saveSettings: (next) => this.call('mcp:save-settings', next),
      log: () => this.call('mcp:log'),
      logClear: () => this.call('mcp:log-clear'),
      on: (cb) => this.client.on('mcp:event', cb)
    }
  }

  call(method, ...params) {
    return this.client.request(method, params)
  }

  // Экспорт: оболочка спрашивает, куда писать (нативный диалог), sidecar пишет
  // файл по этому пути. В браузере пути нет — отдаём содержимое на download.
  async exportConnections() {
    if (!this.dialogs.native) {
      const res = await this.call('connections:export-data')
      if (!res.ok) return res
      this.dialogs.download(res.data.fileName, res.data.json)
      return { ok: true, data: res.data.fileName }
    }
    const path = await this.dialogs.savePath(EXPORT_FILE)
    if (!path) return { ok: false, canceled: true }
    return this.call('connections:export-to', path)
  }

  async importConnections() {
    if (!this.dialogs.native) {
      const file = await this.dialogs.pickText()
      if (!file) return { ok: false, canceled: true }
      return this.call('connections:import-data', file.text)
    }
    const path = await this.dialogs.pickPath()
    if (!path) return { ok: false, canceled: true }
    return this.call('connections:import-from', path)
  }
}
