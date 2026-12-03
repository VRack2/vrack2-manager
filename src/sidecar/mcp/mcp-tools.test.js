// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { McpTools, HIDDEN_COMMANDS } from './mcp-tools.js'

function fakeSession(map) {
  return {
    calls: [],
    async command(cmd, payload) {
      this.calls.push([cmd, payload])
      if (cmd in map) return { ok: true, data: map[cmd] }
      return { ok: false, error: 'нет такой команды' }
    },
  }
}

const catalog = {
  serviceStart: { command: 'serviceStart', description: 'Start a service', level: 2, rules: { service: { type: 'string', require: true, description: 'id' } }, return: { type: 'object' } },
  apiKeyAuth: { command: 'apiKeyAuth', description: 'internal', level: 0, rules: {} },
  commandsList: { command: 'commandsList', level: 1, rules: {} },
}

const submaster = {
  serviceDeviceAction: { command: 'serviceDeviceAction', description: 'Calling a device action', level: 2, rules: { service: { type: 'string', require: true } } },
  deviceStop: { command: 'deviceStop', short: 'Stop device', level: 1, rules: {} },
}

describe('McpTools', () => {
  it('lists commands excluding hidden internal ones', async () => {
    const s = fakeSession({ commandsList: catalog })
    const tools = new McpTools(s)
    const res = await tools.listCommands()
    expect(res.captions).toEqual(['name', 'description', 'level'])
    const names = res.rows.map((r) => r[0])
    expect(names).toEqual(['serviceStart'])
    expect(res.count).toBe(1)
  })

  it('commandExecute runs a visible command on the current session', async () => {
    const s = fakeSession({ serviceStart: { ok: true } })
    const tools = new McpTools(s)
    const out = await tools.commandExecute('serviceStart', { service: 'x' })
    expect(s.calls).toEqual([['serviceStart', { service: 'x' }]])
    expect(out).toEqual({ ok: true })
  })

  it('rejects hidden commands for execute and info', async () => {
    const s = fakeSession({ commandsList: catalog })
    const tools = new McpTools(s)
    await expect(tools.commandExecute('structureUpdate', {})).rejects.toThrow(/недоступна/)
    await expect(tools.commandInfo('commandsList')).rejects.toThrow(/недоступна/)
    expect(HIDDEN_COMMANDS.has('channelJoin')).toBe(true)
  })

  it('commandInfo builds a compact card with params', async () => {
    const s = fakeSession({ commandsList: catalog })
    const tools = new McpTools(s)
    const card = await tools.commandInfo('serviceStart')
    expect(card.n).toBe('serviceStart')
    expect(card.d).toBe('Start a service')
    expect(card.lvl).toBe(2)
    const p = card.params.rows[0]
    expect(p).toEqual(['service', 'string', true, 'id', null])
  })

  it('propagates session errors as thrown errors', async () => {
    const s = fakeSession({})
    const tools = new McpTools(s)
    await expect(tools.commandExecute('nope', {})).rejects.toThrow('нет такой команды')
  })

  it('compacts the serviceCommandsList catalog into a table', async () => {
    const s = fakeSession({ serviceCommandsList: submaster })
    const tools = new McpTools(s)
    const res = await tools.commandExecute('serviceCommandsList', { service: 'x' })
    expect(res.captions).toEqual(['name', 'description', 'level'])
    expect(res.rows).toEqual([
      ['deviceStop', 'Stop device', 1],
      ['serviceDeviceAction', 'Calling a device action', 2],
    ])
    expect(res.count).toBe(2)
  })

  it('serviceCommandInfo builds a card from the service catalog', async () => {
    const s = fakeSession({ serviceCommandsList: submaster })
    const tools = new McpTools(s)
    const card = await tools.commandExecute('serviceCommandInfo', { service: 'x', command: 'serviceDeviceAction' })
    expect(card.n).toBe('serviceDeviceAction')
    expect(card.params.rows[0][0]).toBe('service')
    expect(s.calls).toEqual([['serviceCommandsList', { service: 'x' }]])
    await expect(tools.commandExecute('serviceCommandInfo', { service: 'x', command: 'zzz' })).rejects.toThrow(/не найдена в сервисе/)
  })
})
