import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DeviceMetricsPanel from './DeviceMetricsPanel.vue'
import { ConsoleWidgets } from '../../../../stores/console-widgets.js'

const structure = {
  Counter1: {
    metrics: {
      'counter.value': { kind: 'one', description: 'Текущее значение счётчика' },
      'counter.total': { kind: 'one', description: 'Сумма всех тиков' },
    },
  },
}

async function mountPanel(command) {
  const w = mount(DeviceMetricsPanel, {
    props: {
      sid: 'ai-demo-counter',
      deviceId: 'Counter1',
      structure,
      command:
        command ??
        vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 5 }] } })),
    },
  })
  await flushPromises()
  return w
}

describe('DeviceMetricsPanel (вкладка «Метрики»)', () => {
  it('renders the metric checkboxes (name + description) and no chart until one is checked', async () => {
    const w = await mountPanel()
    expect(w.findAll('.metric-select__check').length).toBe(2)
    expect(w.findAll('.metric-select__name').map((n) => n.text())).toEqual(['counter.value', 'counter.total'])
    expect(w.find('.metric-select__desc').text()).toBe('Текущее значение счётчика')
    expect(w.find('.metric-chart').exists()).toBe(false)
    expect(w.find('.metrics-deck__empty').exists()).toBe(true)
    w.unmount()
  })

  it('checking a metric starts polling serviceDeviceMetric and shows the chart', async () => {
    const command = vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 5 }] } }))
    const w = await mountPanel(command)
    await w.findAll('.metric-select__check')[0].setValue(true)
    await flushPromises()
    expect(command).toHaveBeenCalledWith(
      'serviceDeviceMetric',
      expect.objectContaining({ service: 'ai-demo-counter', device: 'Counter1', metric: 'counter.value' })
    )
    expect(w.find('.metric-chart').exists()).toBe(true)
    w.unmount()
  })

  it('two checked metrics → two requests, one combined chart series set', async () => {
    const command = vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 1 }] } }))
    const w = await mountPanel(command)
    await w.findAll('.metric-select__check')[0].setValue(true)
    await w.findAll('.metric-select__check')[1].setValue(true)
    await flushPromises()
    const metrics = command.mock.calls.map((c) => c[1].metric)
    expect(metrics).toContain('counter.value')
    expect(metrics).toContain('counter.total')
    expect(w.findAll('.metric-chart')).toHaveLength(1)
    w.unmount()
  })

  it('unchecking everything stops the polling and hides the chart', async () => {
    const w = await mountPanel()
    await w.findAll('.metric-select__check')[0].setValue(true)
    await flushPromises()
    expect(w.find('.metric-chart').exists()).toBe(true)
    await w.findAll('.metric-select__check')[0].setValue(false)
    await flushPromises()
    expect(w.find('.metric-chart').exists()).toBe(false)
    expect(w.find('.metrics-deck__empty').exists()).toBe(true)
    w.unmount()
  })

  it('shows the path header of the device', async () => {
    const w = await mountPanel()
    expect(w.find('.dev-metrics__path').text()).toBe('services.ai-demo-counter.devices.Counter1')
    w.unmount()
  })

  it('without a console store there is no pin button', async () => {
    const w = await mountPanel()
    expect(w.find('.metric-select__pin').exists()).toBe(false)
    w.unmount()
  })

  it('pin button pins the selected metric set to the console store (disabled until selection)', async () => {
    const widgets = new ConsoleWidgets()
    const w = mount(DeviceMetricsPanel, {
      props: {
        sid: 'ai-demo-counter',
        deviceId: 'Counter1',
        structure,
        command: vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 5 }] } })),
      },
      global: { provide: { console: widgets } },
    })
    await flushPromises()
    const pinBtn = w.find('.metric-select__pin')
    expect(pinBtn.exists()).toBe(true)
    expect(pinBtn.element.disabled).toBe(true)
    await w.findAll('.metric-select__check')[0].setValue(true)
    await w.findAll('.metric-select__check')[1].setValue(true)
    await flushPromises()
    expect(pinBtn.element.disabled).toBe(false)
    await pinBtn.trigger('click')
    expect(widgets.metrics).toHaveLength(1)
    expect(widgets.metrics[0]).toMatchObject({ service: 'ai-demo-counter', device: 'Counter1' })
    expect(widgets.metrics[0].metrics).toEqual(['counter.value', 'counter.total'])
    w.unmount()
  })
})
