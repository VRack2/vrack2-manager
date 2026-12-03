import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import { createRouter, createMemoryHistory } from 'vue-router'
import ServiceList from './ServiceList.vue'
import { ServicesStore } from '../../stores/services-store.js'

function makeSession() {
  return { state: reactive({ status: 'connected' }), command: vi.fn(async () => ({ ok: true, data: null })) }
}

function makeStore(data = {}) {
  const store = new ServicesStore()
  store.applySnapshot(data)
  return store
}

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/session/:id', name: 'session-home', component: { template: '<div/>' } },
      { path: '/session/:id/service/:sid', name: 'session-service', component: { template: '<div/>' } }
    ]
  })
}

async function mountList(services, initialRoute = '/session/c1') {
  const router = makeRouter()
  await router.push(initialRoute)
  await router.isReady()
  const w = mount(ServiceList, {
    global: { provide: { session: makeSession(), services }, plugins: [router] }
  })
  w.router = router
  return w
}

const data = {
  'svc-a': { id: 'svc-a', name: 'Alpha', group: 'Beta', run: false, errors: 0, deleted: false },
  'svc-b': { id: 'svc-b', name: 'Zeta', group: 'Beta', run: true, errors: 2, deleted: false },
  'svc-c': { id: 'svc-c', name: 'Gamma', group: 'Alpha', run: false, errors: 0, deleted: false },
  'svc-d': { id: 'svc-d', name: 'Deleted', group: 'Alpha', run: false, errors: 0, deleted: true },
  'svc-e': { id: 'svc-e', name: 'NoGroup', group: '', run: false, errors: 0, deleted: false }
}

function collapsedBody(group) {
  // happy-dom: isVisible() не учитывает inline display:none от v-show,
  // поэтому состояние свёрнутости проверяем по стилю напрямую.
  return group.find('.service-list__folder-body').element.style.display === 'none'
}

describe('ServiceList', () => {
  it('groups services by group and sorts groups and items', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()

    const groupTitles = [...w.findAll('.service-list__group-title')].map((e) => e.text())
    expect(groupTitles[0]).toBe('Alpha')
    expect(groupTitles[1]).toBe('Beta')
    expect(groupTitles).toContain('Без группы')

    expect(w.text()).not.toContain('Deleted')

    const betaGroup = [...w.findAll('.service-list__group')].find((g) => g.find('.service-list__group-title').text() === 'Beta')
    const names = [...betaGroup.findAll('.service-list__item .service-list__name')].map((e) => e.text())
    expect(names).toEqual(['Alpha', 'Zeta'])
  })

  it('shows run indicator and error badge', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()

    const runDots = w.findAll('.service-list__dot.run')
    expect(runDots.length).toBe(1) // только "Zeta" запущен

    const badges = w.findAll('.service-list__badge')
    expect(badges.length).toBe(1)
    expect(badges[0].text()).toBe('2')
  })

  it('re-renders when the store receives a channel update', async () => {
    // Копия данных: applyUpdate мутирует записи стора вместе с общим объектом.
    const store = makeStore(structuredClone(data))
    const w = await mountList(store)
    await flushPromises()
    expect(w.findAll('.service-list__dot.run').length).toBe(1)

    // Сервис запустился — канал обновил стор, список перерисовался сам.
    store.applyUpdate({ id: 'svc-a', run: true })
    await flushPromises()
    expect(w.findAll('.service-list__dot.run').length).toBe(2)
  })

  it('merges groups that differ only by case/whitespace and shows the dominant spelling', async () => {
    const w = await mountList(makeStore({
      a: { id: 'a', name: 'Один', group: 'Сервисы', run: false, errors: 0, deleted: false },
      b: { id: 'b', name: 'Два', group: 'сервисы', run: false, errors: 0, deleted: false },
      c: { id: 'c', name: 'Три', group: ' Сервисы ', run: false, errors: 0, deleted: false }
    }))
    await flushPromises()
    const titles = [...w.findAll('.service-list__group-title')].map((e) => e.text())
    expect(titles).toEqual(['Сервисы'])
    expect(w.findAll('.service-list__item').length).toBe(3)
  })

  it('shows empty state when the store is ready and empty', async () => {
    const w = await mountList(makeStore({}))
    await flushPromises()
    expect(w.find('.service-list__empty').exists()).toBe(true)
    expect(w.text()).toContain('Сервисы не найдены')
  })

  it('shows loading state before the store is ready', async () => {
    const store = new ServicesStore()
    const w = await mountList(store)
    await flushPromises()
    expect(w.text()).toContain('Загрузка')
    store.applySnapshot(data)
    await flushPromises()
    expect(w.findAll('.service-list__item').length).toBe(4)
  })

  it('shows error state when the store reports a channel failure', async () => {
    const store = makeStore()
    store.applyError('boom')
    const w = await mountList(store)
    await flushPromises()
    expect(w.find('.service-list__error').text()).toBe('boom')
  })

  it('filters running-only and stopped-only via the power buttons', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()
    const [onBtn, offBtn] = w.findAll('.service-list__power--run .service-list__power-btn')

    await onBtn.trigger('click')
    await flushPromises()
    const running = [...w.findAll('.service-list__item .service-list__name')].map((e) => e.text())
    expect(running).toEqual(['Zeta'])
    expect(w.find('.service-list__power-btn.power-on').exists()).toBe(true)

    await onBtn.trigger('click') // повторный клик — сброс
    await flushPromises()
    expect(w.findAll('.service-list__item').length).toBe(4)

    await offBtn.trigger('click')
    await flushPromises()
    const stopped = [...w.findAll('.service-list__item .service-list__name')].map((e) => e.text())
    expect(stopped).toEqual(['Gamma', 'Alpha', 'NoGroup'])
    expect(w.find('.service-list__power-btn.power-off').exists()).toBe(true)
  })

  it('shows the empty state when the run filter matches nothing', async () => {
    const w = await mountList(makeStore({
      a: { id: 'a', name: 'Only', group: 'G', run: true, errors: 0, deleted: false }
    }))
    await flushPromises()
    const [, offBtn] = w.findAll('.service-list__power--run .service-list__power-btn')
    await offBtn.trigger('click')
    await flushPromises()
    expect(w.find('.service-list__empty').exists()).toBe(true)
  })

  it('clicking a service navigates to the service route', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()
    const item = [...w.findAll('.service-list__item')].find((el) => el.text().includes('Zeta'))
    await item.trigger('click')
    await flushPromises()
    expect(w.router.currentRoute.value.name).toBe('session-service')
    expect(w.router.currentRoute.value.params.sid).toBe('svc-b')
  })

  it('highlights the service matching the current route', async () => {
    const w = await mountList(makeStore(data), '/session/c1/service/svc-b')
    await flushPromises()
    const active = w.findAll('.service-list__item.active')
    expect(active.length).toBe(1)
    expect(active[0].text()).toContain('Zeta')
  })

  it('counts running and stopped services in each group header', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()
    const beta = w
      .findAll('.service-list__folder')
      .find((f) => f.find('.service-list__group-title').text() === 'Beta')
    expect(beta.find('.count-run').text()).toBe('1')
    expect(beta.find('.count-stopped').text()).toBe('1')

    // В группе Alpha все остановлены — счётчик запущенных не показывается.
    const alpha = w
      .findAll('.service-list__folder')
      .find((f) => f.find('.service-list__group-title').text() === 'Alpha')
    expect(alpha.find('.count-run').exists()).toBe(false)
    expect(alpha.find('.count-stopped').text()).toBe('1')
  })

  it('collapses and expands a group from its folder header', async () => {
    const w = await mountList(makeStore(data))
    await flushPromises()
    const group = () =>
      w.findAll('.service-list__group').find((g) => g.find('.service-list__group-title').text() === 'Beta')

    expect(collapsedBody(group())).toBe(false)

    await group().find('.service-list__folder').trigger('click')
    await flushPromises()
    expect(group().find('.service-list__folder').classes()).toContain('is-collapsed')
    expect(collapsedBody(group())).toBe(true)
    // Остальные группы сворачивание не затрагивает.
    const alpha = w
      .findAll('.service-list__group')
      .find((g) => g.find('.service-list__group-title').text() === 'Alpha')
    expect(collapsedBody(alpha)).toBe(false)

    await group().find('.service-list__folder').trigger('click')
    await flushPromises()
    expect(collapsedBody(group())).toBe(false)
  })

  it('collapses all groups including the active one, and expands them back', async () => {
    // Открыт svc-b — «свернуть всё» сворачивает и его группу, рамка
    // активности переезжает на папку.
    const w = await mountList(makeStore(data), '/session/c1/service/svc-b')
    await flushPromises()
    const [minusBtn, plusBtn] = w.findAll('.service-list__power:not(.service-list__power--run) .service-list__power-btn')

    await minusBtn.trigger('click')
    await flushPromises()
    const states = {}
    for (const g of w.findAll('.service-list__group')) {
      states[g.find('.service-list__group-title').text()] = collapsedBody(g)
    }
    expect(states).toEqual({ Alpha: true, Beta: true, 'Без группы': true })
    const betaFolder = w
      .findAll('.service-list__folder')
      .find((f) => f.find('.service-list__group-title').text() === 'Beta')
    expect(betaFolder.classes()).toEqual(expect.arrayContaining(['is-collapsed', 'is-active']))

    await plusBtn.trigger('click')
    await flushPromises()
    for (const g of w.findAll('.service-list__group')) {
      expect(collapsedBody(g)).toBe(false)
    }
  })

  it('collapsing the active group moves the activity frame to the folder', async () => {
    const w = await mountList(makeStore(data), '/session/c1/service/svc-b')
    await flushPromises()
    const beta = () =>
      w.findAll('.service-list__group').find((g) => g.find('.service-list__group-title').text() === 'Beta')

    // Развёрнутая папка с активным сервисом рамку-активность не получает —
    // она остаётся на самом сервисе.
    expect(beta().find('.service-list__folder').classes()).toContain('is-active')
    expect(beta().find('.service-list__folder').classes()).not.toContain('is-collapsed')

    await beta().find('.service-list__folder').trigger('click')
    await flushPromises()
    const folder = beta().find('.service-list__folder').classes()
    expect(folder).toContain('is-collapsed')
    expect(folder).toContain('is-active')
    expect(collapsedBody(beta())).toBe(true)
  })
})
