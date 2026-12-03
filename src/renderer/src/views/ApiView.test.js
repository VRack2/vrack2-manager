import { describe, it, expect, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import ApiView from './ApiView.vue'

function cmd(name, owner, level, extra = {}) {
  return {
    command: name,
    owner,
    level,
    short: 'short ' + name,
    description: 'desc ' + name,
    rules: {},
    ...extra
  }
}

const COMMANDS = {
  apiKeyAuth: cmd('apiKeyAuth', 'vrack2.Guard', 1000, {
    rules: {
      key: { type: 'string', require: false, example: 'default', description: 'Client authentication key' }
    },
    return: { type: 'object', description: 'Success authorized result', rules: [] }
  }),
  apiKeyList: cmd('apiKeyList', 'vrack2.KeyManager', 1),
  channelJoin: cmd('channelJoin', 'vrack2.Broadcaster', 3)
}

function mountApi(session) {
  return mount(ApiView, { global: { provide: { session } } })
}

function sessionWithCommands() {
  return {
    state: reactive({ status: 'connected', level: 3 }),
    command: async (c) => (c === 'commandsList' ? { ok: true, data: COMMANDS } : { ok: true, data: null })
  }
}

describe('ApiView', () => {
  afterEach(() => {
    delete window.v2
  })

  it('loads commandsList and selects the first command', async () => {
    const w = mountApi(sessionWithCommands())
    await flushPromises()
    expect(w.text()).toContain('apiKeyAuth')
    expect(w.text()).toContain('apiKeyList')
    expect(w.text()).toContain('channelJoin')
    expect(w.find('.cmd-detail__name').text()).toContain('apiKeyAuth')
    expect(w.find('.cmd-detail__desc').text()).toContain('desc apiKeyAuth')
  })

  it('shows request params and example for the selected command', async () => {
    const w = mountApi(sessionWithCommands())
    await flushPromises()
    // apiKeyAuth выбран по умолчанию и имеет параметр `key`
    expect(w.find('.cmd-detail__param-name').text()).toBe('key')
    expect(w.find('.cmd-detail__code').text()).toContain('"command": "apiKeyAuth"')
  })

  it('selects a command on click', async () => {
    const w = mountApi(sessionWithCommands())
    await flushPromises()
    const target = [...w.findAll('.cmd-list__item')].find((el) => el.text().includes('channelJoin'))
    await target.trigger('click')
    expect(w.find('.cmd-detail__name').text()).toContain('channelJoin')
  })

  it('groups commands by owner', async () => {
    const w = mountApi(sessionWithCommands())
    await flushPromises()
    const all = w.findAll('.cmd-list__group-title').map((el) => el.text()).join(' ')
    expect(all).toContain('vrack2.Guard')
    expect(all).toContain('vrack2.KeyManager')
    expect(all).toContain('vrack2.Broadcaster')
  })
})
