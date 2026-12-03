import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DeviceInfoPanel from './DeviceInfoPanel.vue'

const INFO = {
  description: 'Главный модуль сервиса',
  inputs: {
    request: { type: 'return', description: 'HTTP-запрос от HttpServer', required: true, dynamic: false },
    events: { type: 'standart', description: '', required: false, dynamic: true }
  },
  outputs: {
    tracks: { type: 'return', description: 'Операции к TrackManager', required: false, dynamic: false }
  },
  actions: {},
  metrics: {},
  options: {}
}

function mountPanel(command, device = { id: 'Master', type: 'music-stream.Master' }) {
  return mount(DeviceInfoPanel, { props: { command, device } })
}

describe('DeviceInfoPanel (карточка информации об устройстве)', () => {
  it('requests vendorDeviceInfo with vendor and device split from the type', async () => {
    const command = vi.fn(async () => ({ ok: true, data: INFO }))
    mountPanel(command)
    await flushPromises()
    expect(command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'music-stream', device: 'Master' })
  })

  it('renders the title, description and the inputs/outputs sections with port rows', async () => {
    const w = mountPanel(vi.fn(async () => ({ ok: true, data: INFO })))
    await flushPromises()
    expect(w.find('.dev-info__title').text()).toBe('music-stream.Master')
    expect(w.find('.dev-info__desc').text()).toBe('Главный модуль сервиса')
    const titles = [...w.findAll('.dev-info__section-title')].map((h) => h.text())
    expect(titles).toEqual(['Входы', 'Выходы'])
    const ports = [...w.findAll('.dev-port')]
    expect(ports).toHaveLength(3)
    expect(ports[0].find('.dev-port__name').text()).toBe('request')
    expect(ports[0].text()).toContain('*')
    expect(ports[0].text()).toContain('(return)')
    expect(ports[0].text()).toContain('HTTP-запрос от HttpServer')
    expect(ports[1].text()).toContain('[0]')
    expect(ports[1].find('.dev-port__dot').classes()).toContain('dev-port__dot--standart')
    expect(ports[2].find('.dev-port__dot').classes()).toContain('dev-port__dot--return')
  })

  it('hides empty sections and renders actions/metrics/options as entries', async () => {
    const w = mountPanel(
      vi.fn(async () => ({
        ok: true,
        data: {
          inputs: {},
          outputs: {},
          actions: { reload: { type: 'json', description: 'Перечитать конфиг' } },
          metrics: { 'tracks.count': { description: 'Количество треков' } },
          options: {}
        }
      }))
    )
    await flushPromises()
    expect(w.find('.dev-info__desc').exists()).toBe(false)
    expect(w.findAll('.dev-port').length).toBe(0)
    const titles = [...w.findAll('.dev-info__section-title')].map((h) => h.text())
    expect(titles).toEqual(['Экшены', 'Метрики'])
    const entries = [...w.findAll('.dev-entry')]
    expect(entries[0].find('.dev-entry__name').text()).toBe('reload')
    expect(entries[0].text()).toContain('Перечитать конфиг')
    expect(entries[1].find('.dev-entry__name').text()).toBe('tracks.count')
  })

  it('shows the error notice when the command fails', async () => {
    const w = mountPanel(vi.fn(async () => ({ ok: false, error: 'Service not run' })))
    await flushPromises()
    expect(w.find('.dev-info__notice').text()).toBe('Service not run')
    expect(w.find('.dev-info__card').exists()).toBe(false)
  })
})
