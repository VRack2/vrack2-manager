import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import DeviceActionsPanel from './DeviceActionsPanel.vue'
import { ConsoleWidgets } from '../../../../stores/console-widgets.js'

const structure = {
  Counter1: {
    actions: {
      'set.volume': {
        type: 'action',
        description: 'Установка громкости',
        requirements: {
          volume: { type: 'number', require: true, default: 12, rules: [{ name: 'min', args: 0 }, { name: 'max', args: 100 }] },
          comment: { type: 'string', require: false, default: '' },
        },
      },
      reboot: { type: 'action', description: 'Перезагрузка', requirements: {} },
    },
  },
}

async function mountPanel(command) {
  const w = mount(DeviceActionsPanel, {
    props: { sid: 'svc-a', deviceId: 'Counter1', structure, command: command ?? vi.fn(async () => ({ ok: true, data: { done: true } })) },
  })
  await flushPromises()
  return w
}

// Выбор экшена в левой панели по его имени.
async function pick(w, name) {
  const item = w.findAll('.act-list__item').find((b) => b.text().includes(name))
  await item.trigger('click')
  await flushPromises()
}

describe('DeviceActionsPanel (вкладка «Экшены»)', () => {
  afterEach(() => delete window.v2)

  it('renders the action list (name + description) and no form until picked', async () => {
    const w = await mountPanel()
    expect(w.find('.act-list').exists()).toBe(true)
    expect(w.findAll('.act-list__name').map((b) => b.text())).toEqual(['set.volume', 'reboot'])
    expect(w.findAll('.act-list__desc').map((b) => b.text())).toEqual(['Установка громкости', 'Перезагрузка'])
    expect(w.find('.act-form').exists()).toBe(false)
    expect(w.find('.dev-act__pick').exists()).toBe(true)
    w.unmount()
  })

  it('two panes: list on the left, execution on the right', async () => {
    const w = await mountPanel()
    await pick(w, 'set.volume')
    expect(w.find('.dev-act__left .act-list').exists()).toBe(true)
    expect(w.find('.dev-act__right .act-form').exists()).toBe(true)
    w.unmount()
  })

  it('switching action rebuilds the form (empty requirements → no fields)', async () => {
    const w = await mountPanel()
    await pick(w, 'set.volume')
    expect(w.findAll('.act-field')).toHaveLength(2)
    await pick(w, 'reboot')
    expect(w.findAll('.act-field')).toHaveLength(0)
    w.unmount()
  })

  it('marks the picked action active in the list', async () => {
    const w = await mountPanel()
    await pick(w, 'reboot')
    expect(
      w.findAll('.act-list__item').map((b) => b.classes().includes('active'))
    ).toEqual([false, true])
    w.unmount()
  })

  it('cleans types in the payload preview and sends serviceDeviceAction with data', async () => {
    const command = vi.fn(async () => ({ ok: true, data: { result: 'ok' } }))
    const w = await mountPanel(command)
    await pick(w, 'set.volume')
    const volume = w.find('.act-field__input[type="number"]')
    await volume.setValue('35')
    await flushPromises()
    expect(w.find('.act-form').text()).toContain('35')
    await w.find('.act-form__submit').trigger('click')
    await flushPromises()
    expect(command).toHaveBeenCalledWith('serviceDeviceAction', {
      service: 'svc-a',
      device: 'Counter1',
      action: 'set.volume',
      data: { volume: 35 },
    })
    expect(w.text()).toContain('Результат выполнения')
    expect(w.text()).toContain('ok')
    w.unmount()
  })

  it('blocks sending with empty required field and shows the error', async () => {
    const command = vi.fn()
    const w = await mountPanel(command)
    await pick(w, 'set.volume')
    await w.find('.act-field__input[type="number"]').setValue('')
    await w.find('.act-form__submit').trigger('click')
    await flushPromises()
    expect(command).not.toHaveBeenCalled()
    expect(w.find('.act-form__error').exists()).toBe(true)
    w.unmount()
  })

  it('shows server command error as error text', async () => {
    const command = vi.fn(async () => ({ ok: false, error: 'Действие запрещено' }))
    const w = await mountPanel(command)
    await pick(w, 'reboot')
    await w.find('.act-form__submit').trigger('click')
    await flushPromises()
    expect(w.find('.act-form__error').text()).toContain('Действие запрещено')
    w.unmount()
  })

  it('without a console store there is no pin button', async () => {
    const w = await mountPanel()
    expect(w.findAll('.act-list__pin')).toHaveLength(0)
    w.unmount()
  })

  it('pin button adds the action with its spec to the console store', async () => {
    const widgets = new ConsoleWidgets()
    const w = mount(DeviceActionsPanel, {
      props: { sid: 'svc-a', deviceId: 'Counter1', structure, command: vi.fn() },
      global: { provide: { console: widgets } },
    })
    await flushPromises()
    const pins = w.findAll('.act-list__pin')
    expect(pins).toHaveLength(2)
    await pins[0].trigger('click')
    expect(widgets.actions).toHaveLength(1)
    expect(widgets.actions[0]).toMatchObject({
      service: 'svc-a',
      device: 'Counter1',
      action: 'set.volume',
    })
    expect(widgets.actions[0].spec.requirements.volume.require).toBe(true)
    w.unmount()
  })
})
