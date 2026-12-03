import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import KeysView from './KeysView.vue'
import { makeFakeV2 } from '../../../../test/fake-v2.js'

function key(id, name, level) {
  return { id, name, key: 'KID-' + id, level, description: '', private: '' }
}

function mountKeys(session) {
  return mount(KeysView, { global: { provide: { session } } })
}

describe('KeysView', () => {
  beforeEach(() => {
    window.confirm = vi.fn(() => true)
  })
  afterEach(() => {
    delete window.v2
  })

  it('lists keys and selects the first', async () => {
    const session = {
      state: reactive({ status: 'connected', level: 3 }),
      command: async (cmd) =>
        cmd === 'apiKeyList'
          ? { ok: true, data: [key('a', 'Alpha', 1), key('b', 'Beta', 2)] }
          : { ok: true, data: null }
    }
    const w = mountKeys(session)
    await flushPromises()
    expect(w.text()).toContain('Alpha')
    expect(w.text()).toContain('Beta')
    expect(w.find('.key-detail__name').text()).toBe('Alpha')
  })

  it('selects a key on click', async () => {
    const session = {
      state: reactive({}),
      command: async (cmd) =>
        cmd === 'apiKeyList'
          ? { ok: true, data: [key('a', 'Alpha', 1), key('b', 'Beta', 2)] }
          : { ok: true, data: null }
    }
    const w = mountKeys(session)
    await flushPromises()
    const beta = [...w.findAll('.key-list__item')].find((el) => el.text().includes('Beta'))
    await beta.trigger('click')
    expect(w.find('.key-detail__name').text()).toBe('Beta')
  })

  it('deletes a key after confirm and refreshes the list', async () => {
    let store = [key('a', 'Alpha', 1)]
    const command = vi.fn(async (cmd, payload) => {
      if (cmd === 'apiKeyList') return { ok: true, data: [...store] }
      if (cmd === 'apiKeyDelete') {
        store = store.filter((k) => k.id !== payload.id)
        return { ok: true, data: null }
      }
      return { ok: true, data: null }
    })
    const session = { state: reactive({}), command }
    const w = mountKeys(session)
    await flushPromises()
    await w.find('.key-detail__actions .btn.danger').trigger('click')
    await flushPromises()
    expect(window.confirm).toHaveBeenCalled()
    expect(command).toHaveBeenCalledWith('apiKeyDelete', { id: 'a' })
    expect(w.text()).not.toContain('Alpha')
  })
})