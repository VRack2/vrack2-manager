import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { h } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import DeviceView from './DeviceView.vue'
import DeviceInfoPanel from './DeviceInfoPanel.vue'
import DeviceSchemePanel from './DeviceSchemePanel.vue'
import DevicePortsPanel from './Ports/DevicePortsPanel.vue'
import DeviceEventsPanel from './Events/DeviceEventsPanel.vue'

function mountView(over = {}) {
  const command = over.command || vi.fn(async () => ({ ok: true, data: {} }))
  const device = over.device ?? { id: 'Master', type: 'music-stream.Master' }
  const structure =
    over.structure ?? { Master: { id: 'Master', ports: [{ port: 'result', direct: 'output' }] } }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/session/:id/service/:sid/device/:did',
        component: DeviceView,
        props: () => ({ sid: 'music-stream', device, command, structure }),
        children: [
          { path: '', name: 'service-device-info', component: DeviceInfoPanel },
          { path: 'scheme', name: 'service-device-scheme', component: DeviceSchemePanel },
          { path: 'ports', name: 'service-device-ports', component: DevicePortsPanel },
          { path: 'events', name: 'service-device-events', component: DeviceEventsPanel }
        ]
      }
    ]
  })
  const w = mount({ render: () => h(RouterView) }, { global: { plugins: [router] } })
  router.push('/session/s1/service/music-stream/device/Master')
  return { w, command }
}

describe('DeviceView (страница сервиса)', () => {
  it('renders the path header with the service id and device id', async () => {
    const { w } = mountView()
    await flushPromises()
    expect(w.find('.svc-dev__title').text()).toBe('services.music-stream.devices.Master')
    expect(w.find('.svc-dev__type').exists()).toBe(false)
  })

  it('renders four tabs with «Информация» active by default', async () => {
    const { w } = mountView()
    await flushPromises()
    const tabs = [...w.findAll('.svc-dev__tab')]
    expect(tabs.map((tb) => tb.text())).toEqual(['Информация', 'Схема', 'Порты', 'События & Данные'])
    expect(tabs[0].classes()).toContain('active')
    expect(w.find('.dev-info').exists()).toBe(true)
  })

  it('hides the ports tab when the device has no output ports', async () => {
    const { w } = mountView({
      structure: { Master: { id: 'Master', ports: [{ port: 'request', direct: 'input' }] } },
    })
    await flushPromises()
    expect(w.findAll('.svc-dev__tab').map((tb) => tb.text())).toEqual([
      'Информация',
      'Схема',
      'События & Данные',
    ])
  })

  it('loads device info through vendorDeviceInfo split from the device type', async () => {
    const { w, command } = mountView()
    await flushPromises()
    expect(command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'music-stream', device: 'Master' })
    expect(w.find('.dev-info__title').text()).toBe('music-stream.Master')
  })

  it('switches to the scheme tab and renders the local graph canvas', async () => {
    const { w } = mountView({
      structure: {
        Master: {
          id: 'Master',
          type: 'music-stream.Master',
          ports: [{ port: 'request', direct: 'input' }],
          inputs: { request: [{ device: 'HttpServer', port: 'request' }] },
          outputs: {}
        },
        HttpServer: {
          id: 'HttpServer',
          type: 'music-stream.HttpServer',
          ports: [{ port: 'request', direct: 'output' }],
          inputs: {},
          outputs: { request: [{ device: 'Master', port: 'request' }] }
        }
      }
    })
    await flushPromises()
    await w.findAll('.svc-dev__tab')[1].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-dev__tab')[1].classes()).toContain('active')
    expect(w.find('.dev-scheme').exists()).toBe(true)
    expect(w.findAll('.graph-device')).toHaveLength(2)
  })

  it('switches to the ports tab and lists the device outputs only', async () => {
    const { w } = mountView({
      structure: {
        Master: {
          id: 'Master',
          type: 'music-stream.Master',
          ports: [
            { port: 'request', direct: 'input' },
            { port: 'result', direct: 'output', description: 'Result payload' }
          ]
        }
      }
    })
    await flushPromises()
    await w.findAll('.svc-dev__tab')[2].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-dev__tab')[2].classes()).toContain('active')
    expect(w.find('.dev-info').exists()).toBe(false)
    expect(w.find('.dev-ports').exists()).toBe(true)
    const rows = w.findAll('.dev-ports__row')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('result')
    expect(w.text()).not.toContain('request')
  })

  it('switches to the events tab and renders the channels + events panel', async () => {
    const { w } = mountView()
    await flushPromises()
    await w.findAll('.svc-dev__tab')[3].trigger('click')
    await flushPromises()
    expect(w.find('.dev-events-panel').exists()).toBe(true)
    expect(w.findAll('.dev-chips__chip').map((c) => c.text())).toEqual([
      'terminal', 'notify', 'event', 'action', 'alert', 'error', 'render'
    ])
    expect(w.find('.events-viewer').exists()).toBe(true)
  })
})
