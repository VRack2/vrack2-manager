import { describe, it, expect } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DevicePortsPanel from './DevicePortsPanel.vue'
import { ConsoleWidgets } from '../../../../stores/console-widgets.js'

const structure = {
  Counter1: {
    id: 'Counter1',
    type: 'svc.Counter',
    ports: [
      { port: 'set.count', direct: 'input', type: 'return', description: 'Set the counter' },
      { port: 'count.changed', direct: 'output', type: 'publish', description: 'New counter value' },
      { port: 'tick', direct: 'output', type: 'publish' },
    ],
  },
}

async function mountPanel(provide) {
  const w = mount(DevicePortsPanel, {
    props: { sid: 'svc-a', deviceId: 'Counter1', structure },
    global: provide ? { provide } : {},
  })
  await flushPromises()
  return w
}

describe('DevicePortsPanel (вкладка «Порты»)', () => {
  it('lists output ports only, with type and description', async () => {
    const w = await mountPanel({ console: new ConsoleWidgets() })
    expect(w.find('.dev-ports').exists()).toBe(true)
    expect(w.find('.dev-ports__title').text()).toBe('Выходы')
    // Правая панель вкладка не пустая: там подсказка про консоль и захват.
    expect(w.find('.ports-hint').exists()).toBe(true)
    expect(w.find('.ports-hint__title').text()).toBe('Порты в консоли')
    const rows = w.findAll('.dev-ports__row')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('count.changed')
    expect(rows[0].text()).toContain('(publish)')
    expect(rows[0].text()).toContain('New counter value')
    expect(w.text()).not.toContain('set.count')
    w.unmount()
  })

  it('without a console store there is no pin button', async () => {
    const w = await mountPanel()
    expect(w.findAll('.dev-ports__pin')).toHaveLength(0)
    w.unmount()
  })

  it('pin button adds the output port to the console store', async () => {
    const widgets = new ConsoleWidgets()
    const w = await mountPanel({ console: widgets })
    await w.findAll('.dev-ports__pin')[0].trigger('click')
    expect(widgets.ports).toHaveLength(1)
    expect(widgets.ports[0]).toMatchObject({
      service: 'svc-a',
      device: 'Counter1',
      port: 'count.changed',
    })
    w.unmount()
  })

  it('repeated pin clicks keep a single console row for the port', async () => {
    const widgets = new ConsoleWidgets()
    const w = await mountPanel({ console: widgets })
    const pin = w.findAll('.dev-ports__pin')[0]
    await pin.trigger('click')
    await pin.trigger('click')
    await pin.trigger('click')
    expect(widgets.ports).toHaveLength(1)
    w.unmount()
  })

  it('empty state when the device has no outputs', async () => {
    const w = mount(DevicePortsPanel, {
      props: {
        sid: 'svc-a',
        deviceId: 'Loner',
        structure: { Loner: { id: 'Loner', ports: [{ port: 'in', direct: 'input' }] } },
      },
    })
    await flushPromises()
    expect(w.find('.dev-ports__empty').text()).toBe('У устройства нет выходов')
    w.unmount()
  })
})
