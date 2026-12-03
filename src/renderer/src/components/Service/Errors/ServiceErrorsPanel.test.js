import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ServiceErrorsPanel from './ServiceErrorsPanel.vue'

const structured = {
  vError: true,
  name: 'ServiceRuntimeError',
  vShort: 'Worker died',
  vCode: 'E_WORKER',
  message: 'process exited',
  stack: 'at foo\nat bar',
  vAdd: ['stack'],
  vAddErrors: [{ vError: false, message: 'inner fail' }]
}
const plain = { vError: false, message: 'boom' }

function makeSession(list) {
  return {
    command: vi.fn(async (cmd) => {
      if (cmd === 'serviceErrors') return { ok: true, data: list }
      return { ok: true, data: {} }
    })
  }
}

function mountPanel(session, errors = 1, sid = 'svc-a') {
  return mount(ServiceErrorsPanel, {
    props: { command: (c, p) => session.command(c, p), sid, errors }
  })
}

describe('ServiceErrorsPanel', () => {
  it('loads serviceErrors on mount and renders structured error with name, short and code', async () => {
    const session = makeSession([structured])
    const w = mountPanel(session, 2)
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('serviceErrors', { service: 'svc-a' })
    const text = w.text()
    expect(text).toContain('ServiceRuntimeError')
    expect(text).toContain('Worker died')
    expect(text).toContain('(E_WORKER)')
    expect(text).toContain('вложенных ошибок: 1')
    expect(w.find('.svc-errors__list').text()).toContain('Ошибки сервиса (2)')
  })

  it('renders plain error message', async () => {
    const w = mountPanel(makeSession([plain]))
    await flushPromises()
    expect(w.find('.svc-error').text()).toContain('Ошибка: boom')
  })

  it('expands the error to show stack and nested errors', async () => {
    const w = mountPanel(makeSession([structured]))
    await flushPromises()
    expect(w.find('.svc-error__pre').exists()).toBe(false)
    await w.find('.svc-error__toggle').trigger('click')
    expect(w.find('.svc-error__pre').text()).toContain('at foo')
    const child = w.find('.svc-error__child')
    expect(child.exists()).toBe(true)
    expect(child.text()).toContain('inner fail')
  })

  it('shows empty notice when the service has no errors', async () => {
    const w = mountPanel(makeSession([]), 0)
    await flushPromises()
    expect(w.find('.notice').text()).toBe('Нет активных ошибок')
    expect(w.find('.svc-errors__count').text()).toBe('0')
  })

  it('reloads errors when the error counter changes', async () => {
    const session = makeSession([plain])
    const w = mountPanel(session, 0)
    await flushPromises()
    expect(session.command).toHaveBeenCalledTimes(1)
    await w.setProps({ errors: 1 })
    await flushPromises()
    expect(session.command).toHaveBeenCalledTimes(2)
    expect(w.find('.svc-error').text()).toContain('boom')
  })

  it('reloads on sid change', async () => {
    const session = makeSession([plain])
    const w = mountPanel(session)
    await flushPromises()
    await w.setProps({ sid: 'svc-b' })
    await flushPromises()
    const calls = session.command.mock.calls.map((c) => c[1].service)
    expect(calls).toEqual(['svc-a', 'svc-b'])
  })

  it('shows an error line when the command fails', async () => {
    const session = { command: vi.fn(async () => ({ ok: false, error: 'nope' })) }
    const w = mountPanel(session, 3)
    await flushPromises()
    expect(w.find('.notice').text()).toBe('nope')
  })
})
