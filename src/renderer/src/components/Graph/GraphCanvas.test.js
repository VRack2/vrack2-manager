import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import GraphCanvas from './GraphCanvas.vue'

const structure = () => ({
  A: { id: 'A', type: 'x.A', inputs: { in: null }, outputs: { out: [{ device: 'B', port: 'in' }] } },
  B: { id: 'B', type: 'x.B', inputs: { in: [{ device: 'A', port: 'out' }] }, outputs: { out: null } }
})

const card = (w, label) =>
  [...w.findAll('.graph-device')].find((el) => el.text().includes(label))

const cardPos = (el) => ({ left: parseFloat(el.element.style.left), top: parseFloat(el.element.style.top) })

const press = (el, x, y, opts = {}) =>
  el.element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: x, clientY: y, button: 0, ...opts }))
const moveTo = (x, y) =>
  window.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y, button: 0 }))
const release = (x, y) =>
  window.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: x, clientY: y, button: 0 }))

function mountCanvas() {
  // Целочисленные сид-позиции — как после загрузки сохранённой раскладки:
  // групповой сдвиг снапается к сетке без дробных остатков.
  const w = mount(GraphCanvas, {
    props: { structure: structure(), unit: 44, positions: { A: { x: 2, y: 2 }, B: { x: 10, y: 2 } } }
  })
  return w
}

describe('GraphCanvas selection', () => {
  it('click on a card selects it (red), shift+click adds another, background click clears', async () => {
    const w = mountCanvas()
    press(card(w, 'A'), 10, 10)
    release(10, 10)
    await nextTick()
    expect(card(w, 'A').classes()).toContain('is-selected')

    press(card(w, 'B'), 5, 5, { shiftKey: true })
    release(5, 5)
    await nextTick()
    expect(card(w, 'A').classes()).toContain('is-selected')
    expect(card(w, 'B').classes()).toContain('is-selected')

    // Клик по фону — снимает выделение.
    press(w.find('.graph-canvas'), 300, 300)
    release(300, 300)
    await nextTick()
    expect(w.findAll('.is-selected')).toHaveLength(0)
  })

  it('shift+click on an already selected card deselects it only', async () => {
    const w = mountCanvas()
    press(card(w, 'A'), 10, 10)
    release(10, 10)
    await nextTick()
    press(card(w, 'A'), 10, 10, { shiftKey: true })
    release(10, 10)
    await nextTick()
    expect(w.findAll('.is-selected')).toHaveLength(0)
  })

  it('dragging one selected card moves the whole selection, others stay put', async () => {
    const w = mountCanvas()
    // Выделяем обе карты.
    press(card(w, 'A'), 10, 10)
    release(10, 10)
    await nextTick()
    press(card(w, 'B'), 10, 10, { shiftKey: true })
    release(10, 10)
    await nextTick()

    const before = { a: cardPos(card(w, 'A')), b: cardPos(card(w, 'B')), c: cardPos(card(w, 'A')) }

    // Тянем A вправо на 120px с экрана.
    press(card(w, 'A'), 10, 10)
    moveTo(70, 10)
    moveTo(130, 10)
    release(130, 10)
    await nextTick()

    const afterA = cardPos(card(w, 'A'))
    const afterB = cardPos(card(w, 'B'))
    const movedA = afterA.left - before.a.left
    const movedB = afterB.left - before.b.left
    expect(movedA).not.toBe(0)
    // Обе карты сместились одинаково (общий дельта-сдвиг).
    expect(Math.round(movedB)).toBe(Math.round(movedA))
  })

  it('dragging an unselected card moves only it', async () => {
    const w = mountCanvas()
    const beforeB = cardPos(card(w, 'B'))
    press(card(w, 'A'), 10, 10)
    moveTo(80, 10)
    release(80, 10)
    await nextTick()
    expect(cardPos(card(w, 'B')).left).toBe(beforeB.left)
  })
})
