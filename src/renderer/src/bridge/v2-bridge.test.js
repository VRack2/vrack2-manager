import { describe, it, expect, vi } from 'vitest'
import { V2Bridge } from './v2-bridge.js'

function fakeClient() {
  const calls = []
  const channels = new Map()
  const api = {
    calls,
    responses: new Map(),
    request: async (method, params) => {
      calls.push([method, params])
      return api.responses.has(method) ? api.responses.get(method) : { ok: true, data: method }
    },
    on: (channel, cb) => {
      if (!channels.has(channel)) channels.set(channel, [])
      const list = channels.get(channel)
      list.push(cb)
      return () => list.splice(list.indexOf(cb), 1)
    },
    emit(channel, payload) {
      for (const cb of channels.get(channel) || []) cb(payload)
    }
  }
  return api
}

const nativeDialogs = (overrides = {}) => ({
  native: true,
  savePath: async () => '/Users/me/vrack2-connections.json',
  pickPath: async () => '/Users/me/import.json',
  download: vi.fn(),
  pickText: async () => ({ name: 'import.json', text: '[]' }),
  ...overrides
})

function bridge({ client = fakeClient(), dialogs = nativeDialogs(), endpoint = { platform: 'darwin', version: '0.4.2' } } = {}) {
  return { client, dialogs, api: new V2Bridge(client, dialogs, endpoint) }
}

const method = (calls, name) => calls.filter(([m]) => m === name)

describe('V2Bridge (window.v2 over the WS bridge)', () => {
  it('maps every preload method onto its bridge route', async () => {
    const { client, api } = bridge()
    await api.connections.list()
    await api.connections.add({ name: 'A' })
    await api.connections.update({ id: 'a' })
    await api.connections.remove('a')
    await api.connections.test({ id: 'a' })
    await api.session.open('c1')
    await api.session.sync()
    await api.session.close()
    await api.session.command('serviceList', { page: 1 })
    await api.session.channelSubscribe('s', 'd', 'events')
    await api.session.channelUnsubscribe('s', 'd', 'events')
    await api.session.deviceChannels('s', 'd')
    await api.session.channels()
    await api.mcp.status()
    await api.mcp.settings()
    await api.mcp.start()
    await api.mcp.stop()
    await api.mcp.saveSettings({ enabled: true })
    await api.mcp.log()
    await api.mcp.logClear()

    expect(client.calls.map(([m]) => m)).toEqual([
      'connections:list',
      'connections:add',
      'connections:update',
      'connections:remove',
      'connections:test',
      'session:open',
      'session:sync',
      'session:close',
      'session:command',
      'session:channel-subscribe',
      'session:channel-unsubscribe',
      'session:device-channels',
      'session:channels',
      'mcp:status',
      'mcp:settings',
      'mcp:start',
      'mcp:stop',
      'mcp:save-settings',
      'mcp:log',
      'mcp:log-clear'
    ])
    expect(method(client.calls, 'session:command')[0][1]).toEqual(['serviceList', { page: 1 }])
    expect(method(client.calls, 'session:channel-subscribe')[0][1]).toEqual(['s', 'd', 'events'])
  })

  it('exposes platform and version like preload did', () => {
    const { api } = bridge()
    expect(api.platform).toBe('darwin')
    expect(api.appVersion).toBe('0.4.2')
  })

  it('detects the platform without the injected endpoint', () => {
    const { api } = bridge({ endpoint: {} })
    expect(['darwin', 'win32', 'linux']).toContain(api.platform)
  })

  it('export asks the shell for a path, then hands it to the sidecar', async () => {
    const { client, api } = bridge()
    const res = await api.connections.export()
    expect(res).toEqual({ ok: true, data: 'connections:export-to' })
    expect(method(client.calls, 'connections:export-to')[0][1]).toEqual(['/Users/me/vrack2-connections.json'])
  })

  it('a canceled export dialog is not an error (and never calls the sidecar)', async () => {
    const { client, api } = bridge({ dialogs: nativeDialogs({ savePath: async () => null }) })
    expect(await api.connections.export()).toEqual({ ok: false, canceled: true })
    expect(method(client.calls, 'connections:export-to')).toEqual([])
  })

  it('import reads the picked file through the sidecar', async () => {
    const { client, api } = bridge()
    client.responses.set('connections:import-from', { ok: true, data: { total: 3, file: '/x.json' } })
    expect(await api.connections.import()).toEqual({ ok: true, data: { total: 3, file: '/x.json' } })
    expect(method(client.calls, 'connections:import-from')[0][1]).toEqual(['/Users/me/import.json'])
  })

  it('in a plain browser it downloads the export and imports picked file contents', async () => {
    const dialogs = nativeDialogs({ native: false })
    const { client, api } = bridge({ dialogs })
    client.responses.set('connections:export-data', { ok: true, data: { fileName: 'vrack2-connections.json', json: '[]' } })
    expect(await api.connections.export()).toEqual({ ok: true, data: 'vrack2-connections.json' })
    expect(dialogs.download).toHaveBeenCalledWith('vrack2-connections.json', '[]')

    expect(await api.connections.import()).toEqual({ ok: true, data: 'connections:import-data' })
    expect(method(client.calls, 'connections:import-data')[0][1]).toEqual(['[]'])
  })

  it('a canceled browser file picker is not an error', async () => {
    const { api } = bridge({ dialogs: nativeDialogs({ native: false, pickText: async () => null }) })
    expect(await api.connections.import()).toEqual({ ok: false, canceled: true })
  })

  it('session.on receives {event, payload} frames, like ipcRenderer did', () => {
    const { client, api } = bridge()
    const seen = []
    const off = api.session.on((msg) => seen.push(msg))
    client.emit('session:event', { event: 'status', payload: { status: 'connected' } })
    off()
    client.emit('session:event', { event: 'status', payload: { status: 'ignored' } })
    expect(seen).toEqual([{ event: 'status', payload: { status: 'connected' } }])
  })

  it('mcp.on receives journal and status frames', () => {
    const { client, api } = bridge()
    const seen = []
    api.mcp.on((msg) => seen.push(msg.event))
    client.emit('mcp:event', { event: 'journal', payload: { tool: 'commands_list' } })
    expect(seen).toEqual(['journal'])
  })
})
