import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ConsolePanel from './ConsolePanel.vue'
import { ConsoleWidgets } from '../../stores/console-widgets.js'
import { ChannelsFeed } from '../../stores/channels-feed.js'

const spec = {
  type: 'action',
  description: 'Перезагрузка',
  requirements: {
    delay: { type: 'number', require: true, default: 0 },
  },
}

async function mountConsole({ widgets = new ConsoleWidgets(), command = vi.fn(async () => ({ ok: true, data: { done: true } })) } = {}) {
  const w = mount(ConsolePanel, {
    global: {
      // Teleport уводит кнопку в слот топбара (за пределы wrapper'а) — в тесте
      // стабим, чтобы кнопка осталась inline и w.find её видел.
      stubs: { Teleport: true },
      provide: {
        console: widgets,
        session: { state: {}, command },
        channelsFeed: new ChannelsFeed(),
      },
    },
  })
  await flushPromises()
  return { w, widgets, command }
}

describe('ConsolePanel (консоль сессии)', () => {
  afterEach(() => delete window.v2)

  it('shows only the floating button; the panel opens on click', async () => {
    const { w } = await mountConsole()
    expect(w.find('.console').attributes('style') ?? '').toContain('display: none')
    expect(w.find('.topbar__console').exists()).toBe(true)
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.console').attributes('style') ?? '').not.toContain('display: none')
    expect(w.find('.console__empty').exists()).toBe(true)
    w.unmount()
  })

  it('renders a pinned action as a working form card with its path', async () => {
    const { w, widgets } = await mountConsole()
    widgets.addAction('svc-a', 'Counter1', 'reboot', spec)
    await flushPromises()
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.console__tab--actions').text()).toBe('Экшены (1)')
    // Отдельной строки-заголовка нет: «Открепить» стоит в хедере пути слева.
    expect(w.find('.act-form__path').text()).toBe('services.svc-a.devices.Counter1: reboot')
    expect(w.find('.act-form__path .unpin-btn').exists()).toBe(true)
    expect(w.findAll('.act-field')).toHaveLength(1)
    w.unmount()
  })

  it('sends the pinned action and shows the result', async () => {
    const command = vi.fn(async () => ({ ok: true, data: { status: 'ok' } }))
    const { w, widgets } = await mountConsole({ command })
    widgets.addAction('svc-a', 'Counter1', 'reboot', spec)
    await w.find('.topbar__console').trigger('click')
    await w.find('.act-form__submit').trigger('click')
    await flushPromises()
    expect(command).toHaveBeenCalledWith('serviceDeviceAction', {
      service: 'svc-a',
      device: 'Counter1',
      action: 'reboot',
      data: { delay: 0 },
    })
    expect(w.text()).toContain('ok')
    w.unmount()
  })

  it('unpins via the remove button', async () => {
    const { w, widgets } = await mountConsole()
    const pin = widgets.addAction('svc-a', 'Counter1', 'reboot', spec)
    await w.find('.topbar__console').trigger('click')
    await w.find('.unpin-btn').trigger('click')
    await flushPromises()
    expect(widgets.actions).toHaveLength(0)
    expect(w.find('.console__empty').exists()).toBe(true)
    w.unmount()
  })

  it('keeps the form model while navigating away (store survives, open state reverts)', async () => {
    const { w, widgets } = await mountConsole()
    widgets.addAction('svc-a', 'Counter1', 'reboot', spec)
    await w.find('.topbar__console').trigger('click')
    await w.find('.act-field__input[type="number"]').setValue('42')
    await w.find('.console__close').trigger('click')
    expect(w.find('.console').attributes('style') ?? '').toContain('display: none')
    expect(widgets.actions).toHaveLength(1)
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.act-field__input[type="number"]').element.value).toBe('42')
    w.unmount()
  })

  it('metrics tab: pin a set → its own chart card with both series and detach', async () => {
    const command = vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 3 }] } }))
    const { w, widgets } = await mountConsole({ command })
    const pin = widgets.addMetrics('svc-a', 'Counter1', ['counter.value', 'counter.total'])
    await flushPromises()
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.console__tab--metrics').text()).toBe('Метрики (1)')
    await w.find('.console__tab--metrics').trigger('click')
    const card = w.find('.console-metric')
    expect(card.exists()).toBe(true)
    expect(card.find('.console-metric__path').text()).toBe(
      'services.svc-a.devices.Counter1: counter.value, counter.total'
    )
    expect(card.find('.metric-chart').exists()).toBe(true)
    // Один набор = один график, на обе метрики уходят запросы.
    const asked = command.mock.calls.map((c) => c[1].metric)
    expect(asked).toContain('counter.value')
    expect(asked).toContain('counter.total')
    await card.find('.unpin-btn').trigger('click')
    expect(widgets.metrics).toHaveLength(0)
    expect(w.find('.console__body--metrics .console__empty').exists()).toBe(true)
    expect(pin.id).toBeTruthy()
    w.unmount()
  })

  it('two metric pins → two independent chart cards', async () => {
    const { w, widgets } = await mountConsole()
    widgets.addMetrics('svc-a', 'Counter1', ['counter.value'])
    widgets.addMetrics('svc-a', 'Counter1', ['counter.total'])
    await w.find('.topbar__console').trigger('click')
    await w.find('.console__tab--metrics').trigger('click')
    expect(w.findAll('.console-metric')).toHaveLength(2)
    expect(w.findAll('.metric-chart')).toHaveLength(2)
    w.unmount()
  })

  it('ports tab: pinned output → capture card; play sends serviceDeviceOutputListen; unpin removes', async () => {
    const command = vi.fn(async () => ({ ok: true, data: '{"value":7}' }))
    const { w, widgets } = await mountConsole({ command })
    const pin = widgets.addPort('svc-a', 'Counter1', 'count.changed')
    await flushPromises()
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.console__tab--ports').text()).toBe('Порты (1)')
    await w.find('.console__tab--ports').trigger('click')
    const card = w.find('.console-port')
    expect(card.exists()).toBe(true)
    expect(card.find('.console-port__path').text()).toBe(
      'services.svc-a.devices.Counter1.outputs.count.changed'
    )
    await card.find('.console-port__play').trigger('click')
    await flushPromises()
    expect(command).toHaveBeenCalledWith('serviceDeviceOutputListen', {
      service: 'svc-a',
      device: 'Counter1',
      port: 'count.changed',
      timeout: 4000,
    })
    expect(card.find('.console-port__pre').text()).toBe('{"value":7}')
    await card.find('.unpin-btn').trigger('click')
    expect(widgets.ports).toHaveLength(0)
    expect(w.find('.console__body--ports .console__empty').exists()).toBe(true)
    expect(pin.id).toBeTruthy()
    w.unmount()
  })

  it('left panel shows active channels and can disconnect one', async () => {
    let unsubbed = null
    window.v2 = { session: { channelUnsubscribe: async (s, d, t) => ((unsubbed = [s, d, t]), { ok: true }) } }
    const feed = new ChannelsFeed()
    feed.state.channels = [{ service: 'svc-a', device: 'C1', target: 'terminal' }]
    const w = mount(ConsolePanel, {
      global: { stubs: { Teleport: true }, provide: { console: new ConsoleWidgets(), session: { state: {}, command: vi.fn() }, channelsFeed: feed } },
    })
    await flushPromises()
    await w.find('.topbar__console').trigger('click')
    expect(w.find('.console__tab--channels').text()).toBe('Рабочие каналы (1)')
    const row = w.find('.console-ch__row')
    expect(row.exists()).toBe(true)
    expect(row.find('.console-ch__path').text()).toBe('services.svc-a.devices.C1.terminal')
    await row.find('.console-ch__off').trigger('click')
    await flushPromises()
    expect(unsubbed).toEqual(['svc-a', 'C1', 'terminal'])
    w.unmount()
    delete window.v2
  })

  it('left panel event tab lists events across channels; shares tab shows live data', async () => {
    const feed = new ChannelsFeed()
    feed.state.events = [
      { id: 1, service: 'svc-a', device: 'C1', target: 'terminal', message: 'Threshold', trace: null, timestamp: 5 },
      { id: 2, service: 'svc-b', device: 'M9', target: 'error', message: 'fail', trace: null, timestamp: 6 },
    ]
    feed.state.shares = { 'svc-a': { C1: { value: 7, total: 42 } } }
    const w = mount(ConsolePanel, {
      global: { stubs: { Teleport: true }, provide: { console: new ConsoleWidgets(), session: { state: {}, command: vi.fn() }, channelsFeed: feed } },
    })
    await flushPromises()
    await w.find('.topbar__console').trigger('click')
    await w.find('.console__tab--events').trigger('click')
    expect(w.findAll('.console-events .event-item')).toHaveLength(2)
    // Общий пул показывается newest-first (тот же EventsViewer, что и на вкладке устройства).
    expect(w.find('.console-events .event-item').text()).toContain('services.svc-b.devices.M9.error')
    // Управление общее: «развернуть всё» раскрывает payload строк консоли.
    await w.findAll('.console-events .events-viewer__btn')[3].trigger('click') // plus
    expect(w.find('.console-events .event-item .event-item__trace').exists()).toBe(true)
    // …а «удалить» чистит весь пул принятых событий стора.
    await w.findAll('.console-events .events-viewer__btn')[2].trigger('click') // clear
    await flushPromises()
    expect(feed.state.events).toHaveLength(0)
    expect(w.find('.console__tab--events').text()).toContain('(0)')
    expect(w.find('.console__body--events .console__empty').exists()).toBe(true)
    await w.find('.console__tab--shares').trigger('click')
    expect(w.find('.console-shares').text()).toContain('svc-a')
    expect(w.find('.console-shares').text()).toContain('42')
    w.unmount()
  })
})
