import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ConnectionFormModal from './ConnectionFormModal.vue'

function mountModal(model = { mode: 'add' }) {
  return mount(ConnectionFormModal, { props: { model } })
}

// Buttons render in order: [✕ (head), Отмена, Добавить/Сохранить (primary)].
function submitButton(wrapper) {
  const buttons = wrapper.findAll('button')
  return buttons[buttons.length - 1]
}

describe('ConnectionFormModal', () => {
  it('prefills defaults in add mode', () => {
    const w = mountModal({ mode: 'add' })
    const [name, address, secret] = w.findAll('input')
    expect(name.element.value).toBe('localhost')
    expect(address.element.value).toBe('ws://127.0.0.1:4044')
    expect(secret.element.value).toBe('default')
  })

  it('prefills from conn in edit mode', () => {
    const w = mountModal({
      mode: 'edit',
      conn: { id: 'x', name: 'Prod', address: 'ws://prod:4404', secret: 'kid', private: 'PEM', description: 'main' }
    })
    const [name, address, secret] = w.findAll('input')
    expect(name.element.value).toBe('Prod')
    expect(address.element.value).toBe('ws://prod:4404')
    expect(secret.element.value).toBe('kid')
  })

  it('blocks save when the address is empty', async () => {
    const w = mountModal({ mode: 'add' })
    const [, address] = w.findAll('input')
    await address.setValue('')
    await submitButton(w).trigger('click')
    expect(w.find('.conn-form__error').text()).toContain('Укажите адрес WebSocket')
    expect(w.emitted('save')).toBeUndefined()
  })

  it('blocks save when the KID (secret) is empty', async () => {
    const w = mountModal({ mode: 'add' })
    const [, , secret] = w.findAll('input')
    await secret.setValue('')
    await submitButton(w).trigger('click')
    expect(w.find('.conn-form__error').text()).toContain('Укажите идентификатор ключа')
    expect(w.emitted('save')).toBeUndefined()
  })

  it('emits save with trimmed values and falls back to address for the name', async () => {
    const w = mountModal({ mode: 'add' })
    const [name, address] = w.findAll('input')
    await name.setValue('   ')
    await address.setValue('  ws://x:1  ')
    await submitButton(w).trigger('click')
    const payload = w.emitted('save')[0][0]
    expect(payload.name).toBe('ws://x:1')
    expect(payload.address).toBe('ws://x:1')
    expect(payload.secret).toBe('default')
  })

  it('emits close when clicking cancel', async () => {
    const w = mountModal({ mode: 'add' })
    const cancel = [...w.findAll('button')].find((b) => b.text().trim() === 'Отмена')
    await cancel.trigger('click')
    expect(w.emitted('close')).toBeTruthy()
  })

  it('emits close on Escape keydown', async () => {
    const w = mountModal({ mode: 'add' })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await w.vm.$nextTick()
    expect(w.emitted('close')).toBeTruthy()
    w.unmount()
  })

  it('removes the Escape listener after unmount', async () => {
    const w = mountModal({ mode: 'add' })
    w.unmount()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await w.vm.$nextTick()
    expect(w.emitted('close')).toBeUndefined()
  })
})
