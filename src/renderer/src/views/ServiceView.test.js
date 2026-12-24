import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive, h } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import ServiceView from './ServiceView.vue'
import ServiceInfoPanel from '../components/Service/Info/ServiceInfoPanel.vue'
import ServiceErrorsPanel from '../components/Service/Errors/ServiceErrorsPanel.vue'
import ServiceJournalPanel from '../components/Service/Journal/ServiceJournalPanel.vue'
import ServiceAiVerifyPanel from '../components/Service/AiVerify/ServiceAiVerifyPanel.vue'
import ServiceDashboardPanel from '../components/Service/Dashboard/ServiceDashboardPanel.vue'
import ServiceApiPanel from '../components/Service/Api/ServiceApiPanel.vue'
import DeviceView from '../components/Service/Device/DeviceView.vue'
import DeviceInfoPanel from '../components/Service/Device/DeviceInfoPanel.vue'
import DeviceSchemePanel from '../components/Service/Device/DeviceSchemePanel.vue'
import DeviceWipPanel from '../components/Service/Device/DeviceWipPanel.vue'
import { ServicesStore } from '../stores/services-store.js'

function makeSession(over = {}) {
  const command = vi.fn(async (cmd) => {
    if (cmd === 'structureGet') {
      return {
        ok: true,
        data: over.structure ?? {
          Counter1: {
            id: 'Counter1',
            type: 'demo.Counter',
            actions: { a1: {}, a2: {} },
            metrics: { m1: {} },
            ports: [{ port: 'out', direct: 'output' }]
          },
          DbCounter1: { id: 'DbCounter1', type: 'demo.DbCounter', actions: { a1: {} }, metrics: {}, ports: [{ port: 'out', direct: 'output' }] }
        }
      }
    }
    if (cmd === 'serviceStop' || cmd === 'serviceStart') {
      return { ok: true, data: { id: 'svc-a', run: cmd === 'serviceStart', errors: 2 } }
    }
    if (cmd === 'serviceMeta') {
      return {
        ok: true,
        data: {
          name: 'Alpha',
          group: 'demo',
          description: 'Test service',
          system: false,
          autoStart: true,
          autoReload: false,
          isolated: true,
          version: '2.1.0',
          ...(over.meta ?? {})
        }
      }
    }
    return { ok: true, data: {} }
  })
  return { state: reactive({ status: 'connected', level: 1 }), command }
}

function makeServices(over = {}) {
  const store = new ServicesStore()
  store.applySnapshot(over.services ?? {
    'svc-a': { id: 'svc-a', name: 'Alpha', group: 'demo', run: true, errors: 2 }
  })
  return store
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/session/:id/service/:sid',
        component: ServiceView,
        props: (route) => ({ sid: String(route.params.sid) }),
        children: [
          { path: '', name: 'service-info', component: ServiceInfoPanel },
          { path: 'errors', name: 'service-errors', component: ServiceErrorsPanel },
          { path: 'journal', name: 'service-journal', component: ServiceJournalPanel },
          { path: 'aiverify', name: 'service-aiverify', component: ServiceAiVerifyPanel },
          { path: 'dashboard', name: 'service-dashboard', component: ServiceDashboardPanel },
          { path: 'api', name: 'service-api', component: ServiceApiPanel },
          {
            path: 'device/:did',
            name: 'service-device',
            component: DeviceView,
            children: [
              { path: '', name: 'service-device-info', component: DeviceInfoPanel },
              { path: 'scheme', name: 'service-device-scheme', component: DeviceSchemePanel },
              { path: 'ports', name: 'service-device-ports', component: DeviceWipPanel },
              { path: 'metrics', name: 'service-device-metrics', component: DeviceWipPanel },
              { path: 'events', name: 'service-device-events', component: DeviceWipPanel },
              { path: 'actions', name: 'service-device-actions', component: DeviceWipPanel }
            ]
          }
        ]
      }
    ]
  })
}

function mountView(session, services, sid = 'svc-a') {
  const router = makeRouter()
  const w = mount({ render: () => h(RouterView) }, {
    global: { provide: { session, services }, plugins: [router] }
  })
  router.push(`/session/s1/service/${sid}`)
  return w
}

describe('ServiceView (средняя панель сервиса)', () => {
  it('requests structureGet on mount (live state comes from the store)', async () => {
    const session = makeSession()
    mountView(session, makeServices())
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('structureGet', { id: 'svc-a' })
    expect(session.command).not.toHaveBeenCalledWith('serviceUpdateList', {})
  })

  it('renders the header with the service name and identifier from the store', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    expect(w.find('.svc-panel__title').text()).toBe('Alpha')
    expect(w.find('.svc-panel__id').text()).toBe('svc-a')
  })

  it('falls back to the service id when the store has no entry', async () => {
    const w = mountView(makeSession(), makeServices({ services: {} }), 'svc-x')
    await flushPromises()
    expect(w.find('.svc-panel__title').text()).toBe('svc-x')
  })

  it('renders the control section with the five buttons (no headers)', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    expect(w.find('.svc-panel__section-title').exists()).toBe(false)
    for (const c of ['check', 'start', 'stop', 'restart', 'clear']) {
      expect(w.find('.svc-controls__btn--' + c).exists()).toBe(true)
    }
  })

  it('renders the seven sections of the service with the errors count', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items.map((i) => i.find('.svc-panel__menu-label').text())).toEqual([
      'Информация',
      'Ошибки',
      'Журнал',
      'AI Проверки',
      'Дашборд',
      'Структура Сервиса',
      'API Сервиса'
    ])
    expect(items[1].find('.svc-panel__menu-count').text()).toBe('2')
  })

  it('renders devices with id, vendor.type and m/a badges', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    const devices = [...w.findAll('.svc-panel__device')]
    expect(devices.map((d) => d.find('.svc-panel__device-id').text())).toEqual(['Counter1', 'DbCounter1'])
    expect(devices[0].find('.svc-panel__device-type').text()).toBe('demo.Counter')
    const counterBadges = [...devices[0].findAll('.svc-panel__badge')].map((b) => b.text())
    expect(counterBadges).toEqual(['m', 'a'])
    const dbBadges = [...devices[1].findAll('.svc-panel__badge')].map((b) => b.text())
    expect(dbBadges).toEqual(['a'])
  })

  it('highlights the clicked device', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__device')[1].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-panel__device')[1].classes()).toContain('active')
  })

  it('opens the device page on device click', async () => {
    const session = makeSession()
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__device')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(true)
    expect(w.find('.svc-dev__title').text()).toBe('services.svc-a.devices.Counter1')
    expect(session.command).toHaveBeenCalledWith('vendorDeviceInfo', { vendor: 'demo', device: 'Counter' })
    expect(w.find('.svc-info').exists()).toBe(false)
  })

  it('returns from the device page to a section on menu click', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__device')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(true)
    await w.findAll('.svc-panel__menu-item')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(false)
    expect(w.find('.svc-info').exists()).toBe(true)
  })

  it('stopping the service while on the device page returns to information', async () => {
    const services = makeServices()
    const w = mountView(makeSession(), services)
    await flushPromises()
    await w.findAll('.svc-panel__device')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(true)
    services.applyUpdate({ id: 'svc-a', run: false, errors: 0 })
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(false)
    expect(w.find('.svc-info').exists()).toBe(true)
  })

  it('sends serviceStop with the service param', async () => {
    const session = makeSession()
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.find('.svc-controls__btn--stop').trigger('click')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('serviceStop', { service: 'svc-a' })
  })

  it('restart stops then starts the service', async () => {
    const session = makeSession()
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.find('.svc-controls__btn--restart').trigger('click')
    await flushPromises()
    const cmds = session.command.mock.calls.map((c) => c[0])
    expect(cmds).toContain('serviceStop')
    expect(cmds).toContain('serviceStart')
    expect(cmds.indexOf('serviceStop')).toBeLessThan(cmds.indexOf('serviceStart'))
  })

  it('converges stop/stop state without extra commands (store-driven)', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    // Запуск запрещён: сервис запущен.
    expect(w.find('.svc-controls__btn--start').attributes('disabled')).toBeDefined()
    // Остановка: start снова доступен.
    await w.find('.svc-controls__btn--stop').trigger('click')
    await flushPromises()
    expect(w.find('.svc-controls__btn--start').attributes('disabled')).toBeUndefined()
  })

  it('shows an empty message when the structure is empty', async () => {
    const w = mountView(makeSession({ structure: {} }), makeServices())
    await flushPromises()
    expect(w.find('.svc-panel__empty').text()).toBe('Нет устройств')
    expect(w.findAll('.svc-panel__device').length).toBe(0)
  })

  it('reloads structure and clears selection when sid changes (same component)', async () => {
    const session = makeSession()
    const services = makeServices({
      services: {
        'svc-a': { id: 'svc-a', name: 'Alpha', group: 'demo', run: true, errors: 0 },
        'svc-b': { id: 'svc-b', name: 'Beta', group: 'demo', run: true, errors: 1 }
      }
    })
    const router = makeRouter()
    const w = mount({ render: () => h(RouterView) }, {
      global: { provide: { session, services }, plugins: [router] }
    })
    await router.push('/session/s1/service/svc-a')
    await flushPromises()
    await w.findAll('.svc-panel__device')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(true)

    await router.push('/session/s1/service/svc-b')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('structureGet', { id: 'svc-b' })
    expect(w.find('.svc-panel__title').text()).toBe('Beta')
    expect(w.findAll('.svc-panel__device.active').length).toBe(0)
  })

  it('does not request structure or show devices while the service is stopped', async () => {
    const session = makeSession()
    const services = makeServices({
      services: { 'svc-a': { id: 'svc-a', name: 'Alpha', group: 'demo', run: false, errors: 0 } }
    })
    const w = mountView(session, services)
    await flushPromises()
    expect(session.command).not.toHaveBeenCalledWith('structureGet', { id: 'svc-a' })
    expect(w.findAll('.svc-panel__device').length).toBe(0)
    expect(w.text()).not.toContain('Устройства')
  })

  it('loads the structure after the service starts', async () => {
    const session = makeSession()
    const services = makeServices({
      services: { 'svc-a': { id: 'svc-a', name: 'Alpha', group: 'demo', run: false, errors: 0 } }
    })
    const w = mountView(session, services)
    await flushPromises()
    expect(w.findAll('.svc-panel__device').length).toBe(0)

    await w.find('.svc-controls__btn--start').trigger('click')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('structureGet', { id: 'svc-a' })
    expect(w.findAll('.svc-panel__device').map((d) => d.find('.svc-panel__device-id').text())).toEqual([
      'Counter1',
      'DbCounter1'
    ])

    await w.find('.svc-controls__btn--stop').trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-panel__device').length).toBe(0)
  })

  it('shows an error line when structureGet fails', async () => {
    const session = {
      state: reactive({ status: 'connected', level: 1 }),
      command: vi.fn(async () => ({ ok: false, error: 'boom' }))
    }
    const w = mountView(session, makeServices())
    await flushPromises()
    expect(w.find('.svc-view__error').text()).toBe('boom')
  })
})

describe('ServiceView (область «Информация»)', () => {
  function makeStoppedServices() {
    const store = new ServicesStore()
    store.applySnapshot({
      'svc-a': {
        id: 'svc-a',
        name: 'Alpha',
        group: 'demo',
        run: false,
        errors: 0,
        deleted: false,
        filePath: '/app/services/alpha.js',
        structurePath: '/app/structures/alpha.json',
        startedAt: Date.now() - 90000
      }
    })
    return store
  }

  it('renders service and metadata cards with the stopped status and metrics notice', async () => {
    const session = makeSession()
    const w = mountView(session, makeStoppedServices())
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('serviceMeta', { service: 'svc-a' })

    const cards = [...w.findAll('.svc-card')]
    expect(cards.map((c) => c.find('.svc-card__title').text())).toEqual(['Сервис', 'Мета данные', 'Описание'])
    expect(w.find('.svc-info__desc-text').text()).toBe('Test service')
    const rows = [...w.findAll('.svc-card__row')].map((r) => [
      r.find('.svc-card__label').text(),
      r.find('.svc-card__value').text()
    ])
    const rowMap = Object.fromEntries(rows)
    expect(rowMap['ID']).toBe('svc-a')
    expect(rowMap['Файл сервиса']).toBe('/app/services/alpha.js')
    expect(rowMap['Версия']).toBe('2.1.0')
    expect(rowMap['Изолированный']).toBe('да')
    expect(rowMap['Авторелоад']).toBe('нет')

    expect(w.find('.svc-info__status').classes()).toContain('is-stop')
    expect(w.find('.svc-info__status').text()).toContain('Остановлен')
    expect(w.find('.notice').text()).toBe('Сервис остановлен — метрики недоступны')
  })

  it('hides the description card when the service has no description', async () => {
    const session = makeSession({ meta: { description: '' } })
    const w = mountView(session, makeStoppedServices())
    await flushPromises()
    expect(w.find('.svc-info__desc').exists()).toBe(false)
    expect(w.find('.svc-info__desc-text').exists()).toBe(false)
    const cards = [...w.findAll('.svc-card')]
    expect(cards.map((c) => c.find('.svc-card__title').text())).toEqual(['Сервис', 'Мета данные'])
  })

  it('marks the «Информация» section active in the service menu', async () => {
    const w = mountView(makeSession(), makeStoppedServices())
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items[0].classes()).toContain('active')
    expect(items.slice(1).every((i) => !i.classes().includes('active'))).toBe(true)
  })

  it('reloads metadata when sid changes on the same component', async () => {
    const session = makeSession()
    const router = makeRouter()
    const w = mount({ render: () => h(RouterView) }, {
      global: { provide: { session, services: makeStoppedServices() }, plugins: [router] }
    })
    await router.push('/session/s1/service/svc-a')
    await flushPromises()
    await router.push('/session/s1/service/svc-b')
    await flushPromises()
    const metaCalls = session.command.mock.calls.filter((c) => c[0] === 'serviceMeta').map((c) => c[1].service)
    expect(metaCalls).toEqual(['svc-a', 'svc-b'])
  })

  it('switches to the errors section on menu click and back to information', async () => {
    const session = makeSession()
    const w = mountView(session, makeStoppedServices())
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[1].trigger('click')
    await flushPromises()
    expect(w.find('.svc-errors').exists()).toBe(true)
    expect(w.find('.svc-info').exists()).toBe(false)
    expect(session.command).toHaveBeenCalledWith('serviceErrors', { service: 'svc-a' })
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items[1].classes()).toContain('active')
    // Журнал — команды мастера: доступен и остановленному сервису.
    expect(items[2].attributes('disabled')).toBeUndefined()
    // AI Проверки — результаты мастера: тоже доступны остановленному.
    expect(items[3].attributes('disabled')).toBeUndefined()
    // Дашборд на остановленном сервисе скрыт из меню.
    expect(items.map((i) => i.find('.svc-panel__menu-label').text())).not.toContain('Дашборд')
    // Структура известна только на запущенном сервисе — тоже задизейблена.
    expect(items[4].attributes('disabled')).toBeDefined()
    await items[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-info').exists()).toBe(true)
  })

  it('journal is available for a running service and loads stats on open', async () => {
    const session = makeSession()
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[2].trigger('click')
    await flushPromises()
    expect(w.find('.svc-jrn').exists()).toBe(true)
    expect(session.command).toHaveBeenCalledWith(
      'serviceLogStats',
      expect.objectContaining({ service: 'svc-a', period: 'now-7d:now', interval: '1d' })
    )
    expect(w.find('.svc-info').exists()).toBe(false)
  })

  it('journal stays open when the service stops (platform-level journal)', async () => {
    const session = makeSession()
    const services = makeServices()
    const w = mountView(session, services)
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[2].trigger('click')
    await flushPromises()
    expect(w.find('.svc-jrn').exists()).toBe(true)
    services.applyUpdate({ id: 'svc-a', run: false, errors: 0 })
    await flushPromises()
    expect(w.find('.svc-jrn').exists()).toBe(true)
    expect(w.find('.svc-info').exists()).toBe(false)
  })

  it('journal menu item is enabled for a stopped service', async () => {
    const services = makeServices({ services: { 'svc-a': { id: 'svc-a', name: 'Alpha', run: false, errors: 0 } } })
    const w = mountView(makeSession(), services)
    await flushPromises()
    expect(w.findAll('.svc-panel__menu-item')[2].attributes('disabled')).toBeUndefined()
  })

  it('AI checks section opens, loads the report feed and stays available for a stopped service', async () => {
    const session = makeSession()
    const services = makeServices({ services: { 'svc-a': { id: 'svc-a', name: 'Alpha', run: false, errors: 0 } } })
    const w = mountView(session, services)
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items[3].attributes('disabled')).toBeUndefined()
    await items[3].trigger('click')
    await flushPromises()
    expect(w.find('.ai-panel').exists()).toBe(true)
    expect(session.command).toHaveBeenCalledWith('aiVerifyReportList', { service: 'svc-a', period: 'now-7d:now', limit: 50 })
    expect(w.findAll('.svc-panel__menu-item')[3].classes()).toContain('active')
  })

  it('dashboard menu item is hidden for a stopped service', async () => {
    const services = makeServices({ services: { 'svc-a': { id: 'svc-a', name: 'Alpha', run: false, errors: 0 } } })
    const w = mountView(makeSession(), services)
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items.map((i) => i.find('.svc-panel__menu-label').text())).toEqual([
      'Информация',
      'Ошибки',
      'Журнал',
      'AI Проверки',
      'Структура Сервиса',
      'API Сервиса'
    ])
  })

  it('dashboard page stays when the service stops and the menu item remains active', async () => {
    const services = makeServices()
    const w = mountView(makeSession(), services)
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[4].trigger('click') // Дашборд
    await flushPromises()
    expect(w.find('.dash-panel').exists()).toBe(true)
    services.applyUpdate({ id: 'svc-a', run: false, errors: 0 })
    await flushPromises()
    // Страницу не выкидывает на «Информацию»: дашборд читается командой мастера.
    expect(w.find('.dash-panel').exists()).toBe(true)
    expect(w.find('.svc-info').exists()).toBe(false)
    const dash = [...w.findAll('.svc-panel__menu-item')].find(
      (i) => i.find('.svc-panel__menu-label').text() === 'Дашборд'
    )
    expect(dash.classes()).toContain('active')
    expect(dash.attributes('disabled')).toBeUndefined()
    // Запуск обратно — пункт возвращается в меню.
    await w.find('.svc-controls__btn--start').trigger('click')
    await flushPromises()
    expect([...w.findAll('.svc-panel__menu-item')].map((i) => i.find('.svc-panel__menu-label').text())).toContain('Дашборд')
  })

  it('direct link to the dashboard of a stopped service keeps the page and the active item', async () => {
    const services = makeServices({ services: { 'svc-a': { id: 'svc-a', name: 'Alpha', run: false, errors: 0 } } })
    const router = makeRouter()
    const w = mount({ render: () => h(RouterView) }, {
      global: { provide: { session: makeSession(), services }, plugins: [router] }
    })
    await router.push('/session/s1/service/svc-a/dashboard')
    await flushPromises()
    expect(w.find('.dash-panel').exists()).toBe(true)
    expect(w.find('.svc-info').exists()).toBe(false)
    const dash = [...w.findAll('.svc-panel__menu-item')].find(
      (i) => i.find('.svc-panel__menu-label').text() === 'Дашборд'
    )
    expect(dash.classes()).toContain('active')
  })

  it('service API is available for a running service and loads the command list', async () => {
    const session = makeSession()
    const w = mountView(session, makeServices())
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items[6].attributes('disabled')).toBeUndefined()
    await items[6].trigger('click')
    await flushPromises()
    expect(w.find('.svc-api').exists()).toBe(true)
    expect(session.command).toHaveBeenCalledWith('serviceCommandsList', { service: 'svc-a' })
    expect(w.find('.svc-info').exists()).toBe(false)
    expect(w.findAll('.svc-panel__menu-item')[6].classes()).toContain('active')
  })

  it('service API menu item is disabled for a stopped service', async () => {
    const services = makeServices({ services: { 'svc-a': { id: 'svc-a', name: 'Alpha', run: false, errors: 0 } } })
    const w = mountView(makeSession(), services)
    await flushPromises()
    expect(w.findAll('.svc-panel__menu-item')[5].attributes('disabled')).toBeDefined()
  })

  it('stopping the service while in its API returns to information', async () => {
    const services = makeServices()
    const w = mountView(makeSession(), services)
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[6].trigger('click')
    await flushPromises()
    expect(w.find('.svc-api').exists()).toBe(true)
    services.applyUpdate({ id: 'svc-a', run: false, errors: 0 })
    await flushPromises()
    expect(w.find('.svc-api').exists()).toBe(false)
    expect(w.find('.svc-info').exists()).toBe(true)
  })
})

describe('ServiceView (модалка «Структура Сервиса»)', () => {
  it('structure menu item is enabled for a running service and opens the modal', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    const items = [...w.findAll('.svc-panel__menu-item')]
    expect(items[5].attributes('disabled')).toBeUndefined()
    await items[5].trigger('click')
    await flushPromises()
    expect(w.find('.svc-structure').exists()).toBe(true)
    // Раздел не переключается: «Информация» остаётся активной.
    expect(w.find('.svc-info').exists()).toBe(true)
    expect(w.findAll('.svc-panel__menu-item')[0].classes()).toContain('active')
  })

  it('closes the modal from its close button', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[5].trigger('click')
    expect(w.find('.svc-structure').exists()).toBe(true)
    await w.find('.svc-structure__close').trigger('click')
    expect(w.find('.svc-structure').exists()).toBe(false)
  })

  it('stopping the service closes the structure modal', async () => {
    const services = makeServices()
    const w = mountView(makeSession(), services)
    await flushPromises()
    await w.findAll('.svc-panel__menu-item')[5].trigger('click')
    expect(w.find('.svc-structure').exists()).toBe(true)
    services.applyUpdate({ id: 'svc-a', run: false, errors: 0 })
    await flushPromises()
    expect(w.find('.svc-structure').exists()).toBe(false)
  })
})

describe('ServiceView (дерево устройств в левой панели)', () => {
  it('caret expands a device into sub-tabs without navigating', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    expect(w.findAll('.svc-panel__subtab').length).toBe(0)
    await w.findAll('.svc-panel__caret')[0].trigger('click')
    await flushPromises()
    expect(w.find('.svc-dev').exists()).toBe(false)
    // Counter1 has actions + metrics → five sub-tabs: row click already opens «Информация».
    expect(w.findAll('.svc-panel__subtab').map((s) => s.text())).toEqual([
      'Схема',
      'Порты',
      'Метрики',
      'События & Данные',
      'Экшены'
    ])
    // Each sub-tab carries its own icon.
    expect(w.findAll('.svc-panel__subtab-icon').length).toBe(5)
  })

  it('device without actions has no «Экшены» sub-tab', async () => {
    const session = makeSession({
      structure: { NoAct: { id: 'NoAct', type: 'demo.Plain', actions: {}, metrics: {}, ports: [{ port: 'out', direct: 'output' }] } }
    })
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__caret')[0].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-panel__subtab').map((s) => s.text())).toEqual([
      'Схема',
      'Порты',
      'События & Данные'
    ])
  })

  it('device without output ports has no «Порты» sub-tab', async () => {
    const session = makeSession({
      structure: {
        NoOut: { id: 'NoOut', type: 'demo.Plain', ports: [{ port: 'req', direct: 'input' }], actions: {}, metrics: {} }
      }
    })
    const w = mountView(session, makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__caret')[0].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-panel__subtab').map((s) => s.text())).toEqual([
      'Схема',
      'События & Данные'
    ])
  })

  it('sub-tab click opens the matching child route and highlights the branch', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__caret')[0].trigger('click')
    await w.findAll('.svc-panel__subtab')[0].trigger('click') // Схема
    await flushPromises()
    expect(w.find('.dev-scheme').exists()).toBe(true)
    expect(w.findAll('.svc-panel__device')[0].classes()).toContain('active')
    const subs = [...w.findAll('.svc-panel__subtab')]
    expect(subs.map((s) => s.classes().includes('active'))).toEqual([true, false, false, false, false])
    // Tree and top tabs stay in sync via the route.
    expect(w.findAll('.svc-dev__tab')[1].classes()).toContain('active')
  })

  it('several devices can stay expanded at once and switching devices keeps branches open', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__caret')[0].trigger('click')
    await w.findAll('.svc-panel__caret')[1].trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(2)
    // Open Counter1's scheme, then jump to DbCounter1's info — both branches remain.
    await w.findAll('.svc-panel__subtab')[0].trigger('click')
    await flushPromises()
    await w.findAll('.svc-panel__subtab')[5].trigger('click')
    await flushPromises()
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(2)
    const second = [...w.findAll('.svc-panel__subtab')].slice(5)
    expect(second.length).toBe(4)
  })

  it('clicking an already expanded device collapses it', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.findAll('.svc-panel__device')[0].trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(1)
    await w.findAll('.svc-panel__device')[0].trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(0)
  })

  it('deep link to a device tab expands its branch and marks the sub-tab', async () => {
    const services = makeServices()
    const router = makeRouter()
    const w = mount({ render: () => h(RouterView) }, {
      global: { provide: { session: makeSession(), services }, plugins: [router] }
    })
    await router.push('/session/s1/service/svc-a/device/Counter1/scheme')
    await flushPromises()
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(1)
    const subs = [...w.findAll('.svc-panel__subtab')]
    expect(subs).toHaveLength(5)
    expect(subs[0].classes()).toContain('active')
  })

  it('header buttons expand every branch and collapse all', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.find('.svc-panel__list-btn[title="Развернуть все"]').trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(2)
    expect(w.findAll('.svc-panel__subtab')).toHaveLength(9)
    await w.find('.svc-panel__list-btn[title="Свернуть все"]').trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(0)
    expect(w.findAll('.svc-panel__subtab')).toHaveLength(0)
    // The open page of the device stays intact after collapsing the tree.
    expect(w.find('.svc-dev').exists()).toBe(false)
  })

  it('filter narrows the device list by id (case-insensitive) and the tree follows', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    expect(w.findAll('.svc-panel__device')).toHaveLength(2)
    await w.find('.svc-panel__filter').setValue('db')
    await flushPromises()
    const ids = w.findAll('.svc-panel__device-id').map((d) => d.text())
    expect(ids).toEqual(['DbCounter1'])
    // Expand-all now applies to the filtered set only.
    await w.find('.svc-panel__list-btn[title="Развернуть все"]').trigger('click')
    expect(w.findAll('.svc-panel__caret.open')).toHaveLength(1)
    await w.find('.svc-panel__filter').setValue('')
    await flushPromises()
    expect(w.findAll('.svc-panel__device')).toHaveLength(2)
  })

  it('filter matches device type and shows a notice when nothing matches', async () => {
    const w = mountView(makeSession(), makeServices())
    await flushPromises()
    await w.find('.svc-panel__filter').setValue('counter')
    await flushPromises()
    expect(w.findAll('.svc-panel__device')).toHaveLength(2)
    await w.find('.svc-panel__filter').setValue('zzz')
    await flushPromises()
    expect(w.findAll('.svc-panel__device')).toHaveLength(0)
    expect(w.find('.svc-panel__empty').text()).toBe('Ничего не найдено')
    // Clearing the filter brings the list back.
    await w.find('.svc-panel__filter').setValue('')
    await flushPromises()
    expect(w.findAll('.svc-panel__device')).toHaveLength(2)
  })
})
