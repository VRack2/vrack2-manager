import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ServiceStructureModal from './ServiceStructureModal.vue'
import GraphCanvas from '../../Graph/GraphCanvas.vue'

function structure() {
  return {
    A: {
      id: 'A',
      type: 'demo.A',
      inputs: { 'api.in': { device: 'B', port: 'out' } },
      outputs: { 'api.out': [{ device: 'B', port: 'in' }] }
    },
    B: { id: 'B', type: 'demo.B', inputs: { in: null }, outputs: { out: [{ device: 'A', port: 'api.in' }] } }
  }
}

function mountModal(struct = structure()) {
  return mount(ServiceStructureModal, { props: { structure: struct } })
}

describe('ServiceStructureModal', () => {
  it('renders a full-screen dialog with the graph canvas', () => {
    const w = mountModal()
    const dialog = w.find('[role="dialog"]')
    expect(dialog.exists()).toBe(true)
    expect(dialog.attributes('aria-label')).toBe('Структура Сервиса')
    expect(w.findComponent(GraphCanvas).exists()).toBe(true)
  })

  it('passes the structure through the legacy adapter to the canvas', () => {
    const w = mountModal()
    const raw = w.findComponent(GraphCanvas).props('structure')
    expect(Object.keys(raw)).toEqual(['A', 'B'])
    expect(raw.A.ports).toEqual([
      { port: 'api.in', direct: 'input' },
      { port: 'api.out', direct: 'output' }
    ])
  })

  it('renders the close button in the canvas toolbar and emits close from it', () => {
    const w = mountModal()
    const close = w.find('.svc-structure__close')
    expect(close.exists()).toBe(true)
    expect(close.element.closest('.graph-toolbar')).not.toBeNull()
    close.trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })

  it('passes saved display cells from the structure to the canvas as positions', () => {
    const struct = structure()
    struct.A.display = { row: 4, col: 7 }
    const w = mountModal(struct)
    expect(w.findComponent(GraphCanvas).props('positions')).toEqual({ A: { x: 7, y: 4 } })
  })

  it('shows the save button only with saveLayout and reports its result', async () => {
    const plain = mountModal()
    expect(plain.find('.svc-structure__save').exists()).toBe(false)

    const saveLayout = vi.fn(async () => ({ ok: true }))
    const w = mount(ServiceStructureModal, { props: { structure: structure(), saveLayout } })
    const btn = w.find('.svc-structure__save')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    await new Promise((r) => setTimeout(r))
    expect(saveLayout).toHaveBeenCalledTimes(1)
    expect(Object.keys(saveLayout.mock.calls[0][0]).sort()).toEqual(['A', 'B'])
    expect(btn.classes()).toContain('svc-structure__save--saved')
  })

  it('marks the save button with an error class when the save fails', async () => {
    const w = mount(ServiceStructureModal, {
      props: { structure: structure(), saveLayout: async () => ({ ok: false, error: 'Service not run' }) }
    })
    const btn = w.find('.svc-structure__save')
    await btn.trigger('click')
    await new Promise((r) => setTimeout(r))
    expect(btn.classes()).toContain('svc-structure__save--error')
    expect(btn.attributes('title')).toBe('Service not run')
  })

  it('reloads the structure from the server via reloadLayout', async () => {
    const plain = mountModal()
    expect(plain.find('.svc-structure__reload').exists()).toBe(false)

    const reloadLayout = vi.fn(async () => ({ ok: true }))
    const w = mount(ServiceStructureModal, { props: { structure: structure(), reloadLayout } })
    const btn = w.find('.svc-structure__reload')
    await btn.trigger('click')
    await new Promise((r) => setTimeout(r))
    expect(reloadLayout).toHaveBeenCalledTimes(1)
    expect(btn.classes()).toContain('svc-structure__save--saved')
  })

  it('emits close on Escape', () => {
    const w = mountModal()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
    // Слушатель снимается при unmount — повторная клавиша безопасна.
    expect(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))).not.toThrow()
  })
})
