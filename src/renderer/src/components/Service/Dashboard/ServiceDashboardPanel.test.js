import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ServiceDashboardPanel from './ServiceDashboardPanel.vue'

const dashboard = {
  version: 1,
  title: 'Demo board',
  devices: [
    {
      id: 'Counter1',
      title: 'Counter',
      shares: [{ path: 'cpu.usage' }, { path: 'state', label: 'State' }],
      metrics: [{ metric: 'counter.value' }]
    },
    { id: 'Gone1', metrics: [{ metric: 'mem.rss', container: 'vrack2' }] }
  ]
}

function dashboardData(over = {}) {
  return {
    service: 'svc-a',
    hasDashboard: true,
    valid: true,
    dashboardPath: '/app/dashboards/svc-a.json',
    problems: [],
    warnings: [],
    dashboard,
    ...over
  }
}

let calls
let handlers

function mockWindowV2(reply) {
  calls = []
  handlers = []
  window.v2 = {
    session: {
      command: async (cmd, payload) => {
        calls.push({ cmd, payload })
        return typeof reply === 'function' ? reply(cmd, payload) : reply
      },
      channelSubscribe: async (service, device, channel) => {
        calls.push({ cmd: 'channelSubscribe', payload: { service, device, channel } })
        return { ok: true }
      },
      channelUnsubscribe: async (service, device, channel) => {
        calls.push({ cmd: 'channelUnsubscribe', payload: { service, device, channel } })
        return { ok: true }
      },
      on: (handler) => {
        handlers.push(handler)
        return () => {}
      }
    }
  }
}

function chartCommand() {
  return vi.fn(async () => ({ ok: true, data: { rows: [{ time: Math.floor(Date.now() / 1000), value: 5 }] } }))
}

function mountPanel(over = {}) {
  const w = mount(ServiceDashboardPanel, {
    props: {
      sid: 'svc-a',
      command: chartCommand(),
      devices: over.devices ?? [{ id: 'Counter1' }, { id: 'Gone1' }],
      run: over.run ?? true
    }
  })
  return w
}

afterEach(() => {
  delete window.v2
})

describe('ServiceDashboardPanel', () => {
  it('empty status renders the empty state with the file path, not an error', async () => {
    mockWindowV2({ ok: true, data: { service: 'svc-a', hasDashboard: false, valid: false, dashboardPath: '/app/dashboards/svc-a.json', problems: [], warnings: [], dashboard: null } })
    const w = mountPanel()
    await flushPromises()
    expect(calls[0].cmd).toBe('serviceDashboard')
    expect(calls[0].payload).toEqual({ service: 'svc-a' })
    expect(w.find('.dash-empty').exists()).toBe(true)
    expect(w.find('.dash-empty__path').text()).toContain('/app/dashboards/svc-a.json')
    expect(w.find('.dash-panel__error').exists()).toBe(false)
    expect(calls.some((c) => c.cmd === 'channelSubscribe')).toBe(false)
    w.unmount()
  })

  it('invalid status renders the problems report as-is', async () => {
    mockWindowV2({ ok: true, data: { service: 'svc-a', hasDashboard: true, valid: false, dashboardPath: null, problems: ['version must be 1'], warnings: ['legacy key ignored'], dashboard: null } })
    const w = mountPanel()
    await flushPromises()
    expect(w.find('.dash-empty').exists()).toBe(false)
    const problems = w.findAll('.dash-problems__section--problems .dash-problems__list li').map((l) => l.text())
    expect(problems).toEqual(['version must be 1'])
    const warnings = w.findAll('.dash-problems__section--warnings .dash-problems__list li').map((l) => l.text())
    expect(warnings).toEqual(['legacy key ignored'])
    expect(calls.some((c) => c.cmd === 'channelSubscribe')).toBe(false)
    w.unmount()
  })

  it('error status shows the inline error and retry re-requests the dashboard', async () => {
    mockWindowV2({ ok: false, error: 'MASTER_NO_ACCESS' })
    const w = mountPanel()
    await flushPromises()
    expect(w.find('.dash-panel__error').text()).toContain('MASTER_NO_ACCESS')
    expect(w.find('.dash-empty').exists()).toBe(false)
    expect(w.find('.dash-panel__retry').exists()).toBe(true)
    await w.find('.dash-panel__retry').trigger('click')
    await flushPromises()
    expect(calls.filter((c) => c.cmd === 'serviceDashboard')).toHaveLength(2)
    w.unmount()
  })

  it('ready status joins render channels, renders blocks in order, feeds live shares and polls charts', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData({ warnings: ['metric not declared'] }) } : { ok: true, data: {} }))
    const command = chartCommand()
    const w = mount(ServiceDashboardPanel, { props: { sid: 'svc-a', command, devices: [{ id: 'Counter1' }], run: true } })
    await flushPromises()

    // Порядок блоков = порядок devices; заголовок — title||id.
    expect(w.findAll('.dash-block__title').map((t) => t.text())).toEqual(['Counter', 'Gone1'])
    expect(w.find('.dash-panel__subtitle').text()).toBe('Demo board')
    // Warnings готового дашборда показываются отчётом.
    expect(w.find('.dash-problems__section--warnings').exists()).toBe(true)

    // Подписки на render-каналы всех блоков после attach.
    const subs = calls.filter((c) => c.cmd === 'channelSubscribe')
    expect(subs.map((s) => s.payload)).toEqual([
      { service: 'svc-a', device: 'Counter1', channel: 'render' },
      { service: 'svc-a', device: 'Gone1', channel: 'render' }
    ])

    // Live-значение прихода deviceShares; отсутствие пути — «Нет данных».
    handlers[0]({ event: 'deviceShares', payload: { service: 'svc-a', device: 'Counter1', data: { cpu: { usage: 12.3456 }, state: 'run' } } })
    await flushPromises()
    const first = w.findAll('.dash-block')[0]
    expect(first.findAll('.dash-share__label').map((l) => l.text())).toEqual(['cpu.usage', 'State'])
    expect(first.findAll('.dash-share__value').map((v) => v.text())).toEqual(['12.346', 'run'])

    // Графики: спецификация резолвера — метрика блока и платформенная метрика
    // с устройством 'system' (сервис 'vrack2').
    const metricCalls = command.mock.calls.filter((c) => c[0] === 'serviceDeviceMetric')
    expect(metricCalls.some(([, p]) => p.service === 'svc-a' && p.device === 'Counter1' && p.metric === 'counter.value' && p.period === 'now-1h:now')).toBe(true)
    expect(metricCalls.some(([, p]) => p.service === 'vrack2' && p.device === 'system' && p.metric === 'mem.rss')).toBe(true)
    w.unmount()
  })

  it('a failing chart shows its own inline error without dropping the block', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData() } : { ok: true, data: {} }))
    const command = vi.fn(async (cmd) =>
      cmd === 'serviceDeviceMetric' ? { ok: false, error: 'no such metric' } : { ok: true, data: {} }
    )
    const w = mount(ServiceDashboardPanel, { props: { sid: 'svc-a', command, devices: [{ id: 'Counter1' }], run: true } })
    await flushPromises()
    const first = w.findAll('.dash-block')[0]
    expect(first.find('.dash-metric__error').text()).toContain('no such metric')
    // Блок и его секция на месте — ошибка не уронила рендер.
    expect(first.find('.dash-block__title').text()).toBe('Counter')
    expect(w.findAll('.dash-block')).toHaveLength(2)
    w.unmount()
  })

  it('blocks are greyed when the service is stopped or the device is unknown', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData() } : { ok: true, data: {} }))
    const w = mount(ServiceDashboardPanel, { props: { sid: 'svc-a', command: chartCommand(), devices: [{ id: 'Counter1' }], run: true } })
    await flushPromises()
    let blocks = w.findAll('.dash-block')
    expect(blocks[0].classes()).not.toContain('dash-block--dimmed')
    expect(blocks[1].classes()).toContain('dash-block--dimmed')

    await w.setProps({ run: false })
    await flushPromises()
    blocks = w.findAll('.dash-block')
    expect(blocks.every((b) => b.classes().includes('dash-block--dimmed'))).toBe(true)
    w.unmount()
  })

  it('blocks show the "id · type" meta line under the title; without a type — only the id', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData() } : { ok: true, data: {} }))
    const w = mount(ServiceDashboardPanel, {
      props: { sid: 'svc-a', command: chartCommand(), devices: [{ id: 'Counter1', type: 'llm-proxy.LLMProvider' }, { id: 'Gone1' }], run: true }
    })
    await flushPromises()
    const blocks = w.findAll('.dash-block')
    expect(blocks[0].find('.dash-block__meta').text()).toBe('Counter1 · llm-proxy.LLMProvider')
    // Типа нет (устройство без type в структуре) — строка всё равно есть, только id;
    // заголовок при пустом title совпадает с id.
    expect(blocks[1].find('.dash-block__meta').text()).toBe('Gone1')
    expect(blocks[1].find('.dash-block__title').text()).toBe('Gone1')
    w.unmount()
  })

  it('unmount unsubscribes all render channels', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData() } : { ok: true, data: {} }))
    const w = mountPanel()
    await flushPromises()
    expect(calls.filter((c) => c.cmd === 'channelSubscribe')).toHaveLength(2)
    w.unmount()
    await flushPromises()
    expect(calls.filter((c) => c.cmd === 'channelUnsubscribe').map((c) => c.payload.device)).toEqual(['Counter1', 'Gone1'])
    expect(calls.filter((c) => c.cmd === 'channelUnsubscribe').every((c) => c.payload.channel === 'render')).toBe(true)
  })

  /*
   * Масонская раскладка: offsetHeight в тестовой среде нулевой — высоты
   * карточек мокаются через Object.defineProperty на DOM-элементе; смена
   * числа колонок управляется подменой window.matchMedia и колбэками change.
   */
  it('masonry: blocks distribute into columns by height; column-count change redistributes keeping order', async () => {
    const nextFrame = () => new Promise((resolve) => window.requestAnimationFrame(() => resolve()))
    const originalMM = window.matchMedia
    const handlers = []
    const mq = { narrow: false, wide: false }
    window.matchMedia = (q) => ({
      get matches() {
        return q.includes('1000px') ? mq.wide : mq.narrow
      },
      addEventListener: (_event, h) => handlers.push(h),
      removeEventListener: () => {}
    })
    try {
      const ids = ['d1', 'd2', 'd3', 'd4', 'd5']
      mockWindowV2((cmd) =>
        cmd === 'serviceDashboard'
          ? { ok: true, data: dashboardData({ dashboard: { version: 1, devices: ids.map((id) => ({ id })) } }) }
          : { ok: true, data: {} }
      )
      const w = mount(ServiceDashboardPanel, {
        props: { sid: 'svc-a', command: chartCommand(), devices: ids.map((id) => ({ id })), run: true }
      })
      await flushPromises()
      // Первичная раскладка — синхронная (watch → applyLayout без rAF),
      // поэтому достаточно flushPromises; rAF-кадр ждём только при смене
      // числа колонок ниже.

      // Базовая линия: узкое окно — одна колонка, порядок блоков сохранён.
      let cols = w.findAll('.dash-panel__col')
      expect(cols).toHaveLength(1)
      expect(cols[0].findAll('.dash-block__title').map((t) => t.text())).toEqual(ids)

      // Мокаем высоты карточек (в тестовой среде offsetHeight = 0).
      const heights = { d1: 100, d2: 200, d3: 150, d4: 300, d5: 120 }
      for (const el of w.findAll('.dash-block')) {
        Object.defineProperty(el.element, 'offsetHeight', {
          value: heights[el.find('.dash-block__title').text()],
          configurable: true
        })
      }

      // Широкое окно → 3 колонки: первый круг 1→2→3, дальше в кратчайшую.
      // c0=100, c1=200, c2=150; d4(300) → c0 → 400; d5(120) → c2 → 270.
      mq.narrow = true
      mq.wide = true
      for (const h of handlers) h({ matches: true })
      await nextFrame()
      cols = w.findAll('.dash-panel__col')
      expect(cols).toHaveLength(3)
      expect(cols.map((c) => c.findAll('.dash-block__title').map((t) => t.text()))).toEqual([
        ['d1', 'd4'],
        ['d2'],
        ['d3', 'd5']
      ])

      // Сужение → 1 колонка, порядок блоков сохранён.
      mq.narrow = false
      mq.wide = false
      for (const h of handlers) h({ matches: false })
      await nextFrame()
      cols = w.findAll('.dash-panel__col')
      expect(cols).toHaveLength(1)
      expect(cols[0].findAll('.dash-block__title').map((t) => t.text())).toEqual(ids)
      w.unmount()
    } finally {
      window.matchMedia = originalMM
    }
  })

  it('changing sid disposes the old subscriptions and loads the new service', async () => {
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData() } : { ok: true, data: {} }))
    const w = mountPanel()
    await flushPromises()
    await w.setProps({ sid: 'svc-b' })
    await flushPromises()
    expect(calls.filter((c) => c.cmd === 'channelUnsubscribe').map((c) => c.payload)).toEqual([
      { service: 'svc-a', device: 'Counter1', channel: 'render' },
      { service: 'svc-a', device: 'Gone1', channel: 'render' }
    ])
    const loads = calls.filter((c) => c.cmd === 'serviceDashboard')
    expect(loads[loads.length - 1].payload).toEqual({ service: 'svc-b' })
    w.unmount()
    await flushPromises()
  })

  it('block weight is inherited by its elements and element weight overrides it; type/unit reach the cards', async () => {
    const board = {
      version: 1,
      devices: [
        {
          id: 'Counter1',
          title: 'Counter',
          weight: 'major',
          shares: [{ path: 'state', type: 'discrete' }, { path: 'flag', weight: 'minor' }],
          metrics: [{ metric: 'counter.value', type: 'counter', unit: '%' }]
        }
      ]
    }
    mockWindowV2((cmd) => (cmd === 'serviceDashboard' ? { ok: true, data: dashboardData({ dashboard: board }) } : { ok: true, data: {} }))
    const w = mount(ServiceDashboardPanel, { props: { sid: 'svc-a', command: chartCommand(), devices: [{ id: 'Counter1' }], run: true } })
    await flushPromises()

    handlers[0]({ event: 'deviceShares', payload: { service: 'svc-a', device: 'Counter1', data: { state: true, flag: 'x' } } })
    await flushPromises()

    const first = w.findAll('.dash-block')[0]
    // Вес блока задаёт глобальную рамку карточки блока.
    expect(first.classes()).toContain('dash-block--major')
    const shares = first.findAll('.dash-share')
    // Share без своего weight наследует блочный major; element-ный minor переопределяет.
    expect(shares[0].classes()).toContain('dash-share--major')
    expect(shares[0].find('.dash-share__lamp').exists()).toBe(true)
    expect(shares[0].find('.dash-share__lamp').classes()).toContain('dash-share__lamp--on')
    expect(shares[1].classes()).toContain('dash-share--minor')

    // Метрика-counter: инкремент за период основным числом с мелкой подписью.
    const metric = first.find('.dash-metric')
    expect(metric.find('.dash-metric__note').text()).toBe('за период')
    w.unmount()
  })
})