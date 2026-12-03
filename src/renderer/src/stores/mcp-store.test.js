// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { McpStore } from './mcp-store.js'

let listeners
let saved
function mockMcp() {
  listeners = []
  saved = { enabled: false, port: 4405, host: '127.0.0.1', token: '' }
  window.v2 = {
    mcp: {
      status: async () => ({ ok: true, data: { running: false, port: 4405, host: '127.0.0.1', tokenProtected: false, endpoint: 'http://127.0.0.1:4405/mcp', error: null } }),
      settings: async () => ({ ok: true, data: { ...saved } }),
      start: vi.fn(async () => ({ ok: true, data: { running: true } })),
      stop: vi.fn(async () => ({ ok: true, data: { running: false } })),
      saveSettings: async (next) => {
        saved = { ...next }
        return { ok: true, data: { running: !!next.enabled, port: next.port, host: next.host, tokenProtected: !!next.token, endpoint: 'x', error: null } }
      },
      log: async () => ({ ok: true, data: [{ id: 7, tool: 'commands_list', ok: true, args: null, summary: '{}', time: 1 }] }),
      logClear: async () => ({ ok: true }),
      on: (cb) => {
        listeners.push(cb)
        return () => {
          listeners = listeners.filter((l) => l !== cb)
        }
      },
    },
  }
}
const emit = (event, payload) => listeners.forEach((l) => l({ event, payload }))

describe('McpStore', () => {
  beforeEach(() => mockMcp())
  afterEach(() => delete window.v2)

  it('loads status, settings and journal', async () => {
    const s = new McpStore()
    await s.load()
    expect(s.state.status.endpoint).toBe('http://127.0.0.1:4405/mcp')
    expect(s.state.settings.port).toBe(4405)
    expect(s.state.journal).toHaveLength(1)
    expect(s.state.loaded).toBe(true)
  })

  it('setEnabled persists via saveSettings and follows the returned status', async () => {
    const s = new McpStore()
    await s.load()
    const res = await s.setEnabled(true)
    expect(res.ok).toBe(true)
    expect(saved.enabled).toBe(true)
    expect(s.state.status.running).toBe(true)
  })

  it('setEnabled keeps settings changed elsewhere while the page was open', async () => {
    const s = new McpStore()
    await s.load()
    saved.token = 'keep-me' // вкладка «Настройки» поменяла токен, страница не знает
    await s.setEnabled(true)
    expect(saved.token).toBe('keep-me')
  })

  it('prepends pushed journal entries newest-first', () => {
    const s = new McpStore()
    s.attach()
    emit('journal', { id: 2, tool: 'command_execute', ok: true })
    emit('journal', { id: 3, tool: 'commands_list', ok: false })
    expect(s.state.journal.map((e) => e.id)).toEqual([3, 2])
    s.detach()
    emit('journal', { id: 4 })
    expect(s.state.journal.map((e) => e.id)).toEqual([3, 2])
  })

  it('status push replaces the status', () => {
    const s = new McpStore()
    s.attach()
    emit('status', { running: true, endpoint: 'e', port: 1, host: 'h', tokenProtected: true, error: null })
    expect(s.state.status.running).toBe(true)
    expect(s.state.status.tokenProtected).toBe(true)
    s.detach()
  })

  it('clearJournal empties after main confirms', async () => {
    const s = new McpStore()
    await s.load()
    await s.clearJournal()
    expect(s.state.journal).toHaveLength(0)
  })
})
