import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import DevicesView from './DevicesView.vue'

function deviceInfo() {
  return {
    description: 'A test device',
    inputs: { in1: { type: 'standart', required: true, description: 'main input' } },
    outputs: { out1: { type: 'return', description: 'main output' } },
    actions: { reboot: { type: 'void', description: 'reboot device' } },
    metrics: { cpu: { interval: 60, tType: 'time', vType: 'number', description: 'cpu load' } },
    options: { mode: { type: 'enum' } }
  }
}

// Сессия-заглушка, эмулирующая vendorList / vendorDevices / vendorDeviceInfo.
function makeSession() {
  const command = vi.fn(async (cmd, payload) => {
    if (cmd === 'vendorList') return { ok: true, data: ['alpha', 'beta'] }
    if (cmd === 'vendorDevices') {
      return { ok: true, data: payload.vendor === 'alpha' ? ['dev1', 'dev2'] : ['x1'] }
    }
    if (cmd === 'vendorDeviceInfo') return { ok: true, data: deviceInfo() }
    return { ok: true, data: null }
  })
  return { state: reactive({ status: 'connected', level: 3 }), command }
}

function mountDevices(session) {
  return mount(DevicesView, { global: { provide: { session } } })
}

describe('DevicesView', () => {
  afterEach(() => {
    delete window.v2
  })

  it('loads vendors, then devices of the first vendor, then device info', async () => {
    const session = makeSession()
    const w = mountDevices(session)
    await flushPromises()

    // Вендоры отрисованы.
    expect(w.findAll('.vendor-list__item').length).toBe(2)
    expect(w.text()).toContain('alpha')
    expect(w.text()).toContain('beta')

    // Для первого вендора (alpha) подгружены устройства.
    expect(session.command).toHaveBeenCalledWith('vendorList', {})
    expect(session.command).toHaveBeenCalledWith('vendorDevices', { vendor: 'alpha' })
    expect(w.findAll('.device-list__item').length).toBe(2)

    // Для первого устройства подгружена информация.
    expect(session.command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'alpha', device: 'dev1' })
    expect(w.find('.device-detail__name').exists()).toBe(true)
    expect(w.text()).toContain('A test device')
  })

  it('switches devices when another vendor is clicked', async () => {
    const session = makeSession()
    const w = mountDevices(session)
    await flushPromises()

    const beta = [...w.findAll('.vendor-list__item')].find((el) => el.text().includes('beta'))
    await beta.trigger('click')
    await flushPromises()

    expect(session.command).toHaveBeenCalledWith('vendorDevices', { vendor: 'beta' })
    // У beta одно устройство x1 — оно выбрано автоматически.
    expect(session.command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'beta', device: 'x1' })
  })

  it('switches device within the same vendor on click', async () => {
    const session = makeSession()
    const w = mountDevices(session)
    await flushPromises()

    const dev2 = [...w.findAll('.device-list__item')].find((el) => el.text().includes('dev2'))
    await dev2.trigger('click')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'alpha', device: 'dev2' })
  })

  it('shows an error when the vendor list fails to load', async () => {
    const session = {
      state: reactive({ status: 'connected', level: 3 }),
      command: async () => ({ ok: false, error: 'boom' })
    }
    const w = mountDevices(session)
    await flushPromises()
    expect(w.find('.view-error').text()).toBe('boom')
  })
})