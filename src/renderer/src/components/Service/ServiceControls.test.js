import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ServiceControls from './ServiceControls.vue'

function mountControls(props) {
  return mount(ServiceControls, { props })
}

describe('ServiceControls', () => {
  it('renders five colored command buttons', () => {
    const w = mountControls({ run: false, errors: 0, busy: false })
    const classes = ['.svc-controls__btn--check', '.svc-controls__btn--start', '.svc-controls__btn--stop', '.svc-controls__btn--restart', '.svc-controls__btn--clear']
    for (const c of classes) expect(w.find(c).exists()).toBe(true)
  })

  it('enables start and disables stop/clear for a stopped error-free service', () => {
    const w = mountControls({ run: false, errors: 0, busy: false })
    expect(w.find('.svc-controls__btn--start').attributes('disabled')).toBeUndefined()
    expect(w.find('.svc-controls__btn--stop').attributes('disabled')).toBeDefined()
    expect(w.find('.svc-controls__btn--clear').attributes('disabled')).toBeDefined()
  })

  it('enables stop and clear for a running service with errors', () => {
    const w = mountControls({ run: true, errors: 2, busy: false })
    expect(w.find('.svc-controls__btn--start').attributes('disabled')).toBeDefined()
    expect(w.find('.svc-controls__btn--stop').attributes('disabled')).toBeUndefined()
    expect(w.find('.svc-controls__btn--clear').attributes('disabled')).toBeUndefined()
    expect(w.find('.svc-controls__badge').text()).toBe('2')
  })

  it('disables everything while busy and emits clicks otherwise', async () => {
    const busy = mountControls({ run: false, errors: 0, busy: true })
    expect(busy.find('.svc-controls__btn--check').attributes('disabled')).toBeDefined()

    const idle = mountControls({ run: false, errors: 0, busy: false })
    await idle.find('.svc-controls__btn--start').trigger('click')
    expect(idle.emitted('start')).toHaveLength(1)
  })
})
