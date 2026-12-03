import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ConnectionManager from './ConnectionManager.vue'
import ConnectionFormModal from './ConnectionFormModal.vue'
import { makeFakeV2 } from '../../../../test/fake-v2.js'

let fake

function conn(id, name, address) {
  return { id, name, address, secret: 's', private: '', description: '' }
}

beforeEach(() => {
  fake = makeFakeV2({})
  window.v2 = fake.v2
  window.confirm = vi.fn(() => true)
})

afterEach(() => {
  delete window.v2
})

async function mountManager() {
  const wrapper = mount(ConnectionManager)
  await flushPromises()
  return wrapper
}

describe('ConnectionManager', () => {
  it('shows the empty state when there are no connections', async () => {
    const w = await mountManager()
    expect(w.text()).toContain('Менеджер подключений')
    expect(w.text()).toContain('Подключений пока нет')
    expect(w.text()).toContain('Список пуст.')
    expect(w.findAll('.card')).toHaveLength(0)
  })

  it('renders one card per connection and the count', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a'), conn('b', 'Beta', 'ws://b')] })
    window.v2 = fake.v2
    const w = await mountManager()
    expect(w.text()).toContain('Подключений: 2')
    expect(w.findAll('.card')).toHaveLength(2)
    expect(w.text()).toContain('Alpha')
    expect(w.text()).toContain('Beta')
  })

  it('opens the add modal when clicking "Добавить"', async () => {
    const w = await mountManager()
    const addBtn = [...w.findAll('button')].find((b) => b.text().includes('Добавить'))
    await addBtn.trigger('click')
    expect(w.findComponent(ConnectionFormModal).exists()).toBe(true)
  })

  it('adds a connection and shows it in the list with a success toast', async () => {
    const w = await mountManager()
    const addBtn = [...w.findAll('button')].find((b) => b.text().includes('Добавить'))
    await addBtn.trigger('click')
    await w.findComponent(ConnectionFormModal).vm.$emit('save', { name: 'New', address: 'ws://new', secret: 's' })
    await flushPromises()
    expect(fake.calls).toContain('add')
    expect(w.findAll('.card')).toHaveLength(1)
    expect(w.text()).toContain('New')
    expect(w.text()).toContain('Сохранено')
  })

  it('shows an error toast and adds nothing when add fails', async () => {
    fake = makeFakeV2({ responses: { add: { ok: false, error: 'boom' } } })
    window.v2 = fake.v2
    const w = await mountManager()
    const addBtn = [...w.findAll('button')].find((b) => b.text().includes('Добавить'))
    await addBtn.trigger('click')
    await w.findComponent(ConnectionFormModal).vm.$emit('save', { name: 'New', address: 'ws://new', secret: 's' })
    await flushPromises()
    expect(w.findAll('.card')).toHaveLength(0)
    expect(w.text()).toContain('boom')
  })

  it('removes a connection after confirm and shows a success toast', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')] })
    window.v2 = fake.v2
    const w = await mountManager()
    await w.find('button.icon-btn.danger').trigger('click')
    await flushPromises()
    expect(window.confirm).toHaveBeenCalled()
    expect(fake.calls).toContain('remove')
    expect(w.findAll('.card')).toHaveLength(0)
    expect(w.text()).toContain('Удалено')
  })

  it('does nothing when the delete is cancelled', async () => {
    window.confirm = vi.fn(() => false)
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')] })
    window.v2 = fake.v2
    const w = await mountManager()
    await w.find('button.icon-btn.danger').trigger('click')
    await flushPromises()
    expect(fake.calls).not.toContain('remove')
    expect(w.findAll('.card')).toHaveLength(1)
  })

  it('keeps the row and shows an error toast when remove fails', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')], responses: { remove: { ok: false, error: 'nope' } } })
    window.v2 = fake.v2
    const w = await mountManager()
    await w.find('button.icon-btn.danger').trigger('click')
    await flushPromises()
    expect(w.findAll('.card')).toHaveLength(1)
    expect(w.text()).toContain('nope')
  })

  it('runs a connection test and shows the ok message', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')] })
    window.v2 = fake.v2
    const w = await mountManager()
    const testBtn = [...w.findAll('button')].find((b) => b.text().trim() === 'Тест')
    await testBtn.trigger('click')
    await flushPromises()
    expect(fake.calls).toContain('test')
    expect(w.text()).toContain('Подключено')
  })

  it('shows a failure message when the connection test fails', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')], responses: { test: { ok: false, error: 'refused' } } })
    window.v2 = fake.v2
    const w = await mountManager()
    const testBtn = [...w.findAll('button')].find((b) => b.text().trim() === 'Тест')
    await testBtn.trigger('click')
    await flushPromises()
    expect(w.text()).toContain('refused')
  })

  it('emits open with the connection id when launching', async () => {
    fake = makeFakeV2({ connections: [conn('a', 'Alpha', 'ws://a')] })
    window.v2 = fake.v2
    const w = await mountManager()
    const launchBtn = [...w.findAll('button')].find((b) => b.text().trim() === 'Запуск')
    await launchBtn.trigger('click')
    expect(w.emitted('open')).toBeTruthy()
    expect(w.emitted('open')[0]).toEqual(['a'])
  })
})
