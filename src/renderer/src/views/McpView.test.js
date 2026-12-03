// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import McpView from './McpView.vue'

function mockMcp({ running = false } = {}) {
  const saved = { enabled: running, port: 4405, host: '127.0.0.1', token: '' }
  const status = () => ({
    ok: true,
    data: { running: saved.enabled, port: saved.port, host: saved.host, tokenProtected: false, endpoint: 'http://127.0.0.1:4405/mcp', error: null },
  })
  window.v2 = {
    mcp: {
      status: async () => status(),
      settings: async () => ({ ok: true, data: { ...saved } }),
      saveSettings: async (next) => {
        Object.assign(saved, next)
        return status()
      },
      log: async () => ({
        ok: true,
        data: [
          { id: 2, tool: 'command_execute', ok: false, args: { name: 'serviceStart', data: { service: 'x' } }, summary: 'boom', time: 100, ms: 4 },
          { id: 1, tool: 'commands_list', ok: true, args: null, summary: '{"count":5}', time: 90, ms: 12 },
        ],
      }),
      logClear: async () => ({ ok: true }),
      on: () => () => {},
    },
  }
  return { saved }
}

function mountView(sessionStatus = 'connected') {
  return mount(McpView, {
    global: { provide: { session: { state: { status: sessionStatus }, command: vi.fn() } } },
  })
}

describe('McpView (страница «MCP сервер»)', () => {
  afterEach(() => delete window.v2)

  it('shows stopped state, switch and journal rows', async () => {
    mockMcp()
    const w = mountView()
    await flushPromises()
    expect(w.find('.mcp-status').exists()).toBe(true)
    expect(w.text()).toContain('Остановлен')
    expect(w.find('.mcp-switch').attributes('aria-checked')).toBe('false')
    expect(w.findAll('.mcp-journal__row')).toHaveLength(2)
    expect(w.find('.mcp-journal__row .mcp-journal__tool').text()).toBe('command_execute')
    expect(w.find('.mcp-journal__row.is-error').exists()).toBe(true)
    w.unmount()
  })

  it('toggling the switch starts the server (status follows main)', async () => {
    const { saved } = mockMcp()
    const w = mountView()
    await flushPromises()
    await w.find('.mcp-switch').trigger('click')
    await flushPromises()
    expect(saved.enabled).toBe(true)
    expect(w.find('.mcp-status').classes()).toContain('is-on')
    expect(w.text()).toContain('Запущен')
    w.unmount()
  })

  it('warns when the server runs but the VRack2 session is closed', async () => {
    mockMcp({ running: true })
    const w = mountView('closed')
    await flushPromises()
    expect(w.find('.mcp-status__note').exists()).toBe(true)
    w.unmount()
  })

  it('expanding a journal row shows args and response; clear empties it', async () => {
    mockMcp()
    const w = mountView()
    await flushPromises()
    await w.findAll('.mcp-journal__row')[0].trigger('click')
    expect(w.find('.mcp-journal__body pre').text()).toContain('serviceStart')
    await w.find('.mcp-journal__clear').trigger('click')
    await flushPromises()
    expect(w.findAll('.mcp-journal__row')).toHaveLength(0)
    expect(w.find('.mcp-journal__empty').exists()).toBe(true)
    w.unmount()
  })
})
