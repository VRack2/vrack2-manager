import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ServiceApiPanel from './ServiceApiPanel.vue'

function apiMap() {
  return {
    startPlayback: {
      command: 'startPlayback',
      owner: 'music-stream.Master',
      short: 'Start playback',
      level: 3,
      description: 'Запуск воспроизведения',
      rules: { track: { type: 'string', require: true, description: 'Track id', example: 't1' } },
      return: { type: 'boolean', description: 'ok' }
    },
    stopPlayback: { command: 'stopPlayback', owner: 'music-stream.Master', short: 'Stop', level: 3 }
  }
}

function mountPanel(over = {}) {
  const command = vi.fn(async (cmd, payload) => {
    if (cmd !== 'serviceCommandsList') return { ok: true, data: {} }
    if (over.fail) return { ok: false, error: 'Service not run' }
    return { ok: true, data: over.data ?? apiMap() }
  })
  const w = mount(ServiceApiPanel, { props: { command, sid: 'svc-a' } })
  return { w, command }
}

describe('ServiceApiPanel', () => {
  it('loads serviceCommandsList for the service on mount and renders the list', async () => {
    const { w, command } = mountPanel()
    await flushPromises()
    expect(command).toHaveBeenCalledWith('serviceCommandsList', { service: 'svc-a' })
    expect(w.find('.cmd-list__title').text()).toBe('API Сервиса')
    const names = w.findAll('.cmd-list__name').map((n) => n.text())
    expect(names).toEqual(['startPlayback', 'stopPlayback'])
  })

  it('selects the first command automatically and shows its detail', async () => {
    const { w } = mountPanel()
    await flushPromises()
    expect(w.find('.cmd-detail__name-cmd').text()).toBe('startPlayback')
    expect(w.findAll('.cmd-detail__param-name').map((n) => n.text())).toEqual(['track'])
  })

  it('switches the detail on list selection', async () => {
    const { w } = mountPanel()
    await flushPromises()
    await w.findAll('.cmd-list__item')[1].trigger('click')
    expect(w.find('.cmd-detail__name-cmd').text()).toBe('stopPlayback')
  })

  it('shows the request error when the server rejects the command', async () => {
    const { w } = mountPanel({ fail: true })
    await flushPromises()
    expect(w.find('.view-error').text()).toBe('Service not run')
    expect(w.find('.cmd-list__empty').exists()).toBe(true)
  })
})
