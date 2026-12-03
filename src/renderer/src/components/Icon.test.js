import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import Icon from './Icon.vue'

// Icon — переиспользуемый SVG-компонент. Ключевое: v-html на <svg> должен
// реально создавать дочерние примитивы (line/rect/path), а не оставлять их пустыми.
describe('Icon', () => {
  it('renders an svg.icon root with the requested size', () => {
    const w = mount(Icon, { props: { name: 'close', size: 16 } })
    const svg = w.find('svg.icon')
    expect(svg.exists()).toBe(true)
    expect(svg.attributes('width')).toBe('16')
    expect(svg.attributes('height')).toBe('16')
  })

  it('renders the correct inner shapes for a known icon', () => {
    // close = две линии
    const w = mount(Icon, { props: { name: 'close' } })
    expect(w.findAll('line').length).toBe(2)
  })

  it('renders different content per icon name', () => {
    // server = 1 rect + 2 line
    const server = mount(Icon, { props: { name: 'server' } })
    expect(server.find('rect').exists()).toBe(true)
    expect(server.findAll('line').length).toBe(2)

    // node = один path (гексагон)
    const node = mount(Icon, { props: { name: 'node' } })
    expect(node.find('path').exists()).toBe(true)
  })

  it('uses currentColor stroke so the icon inherits text color', () => {
    const w = mount(Icon, { props: { name: 'api' } })
    expect(w.find('svg').attributes('stroke')).toBe('currentColor')
  })

  it('renders an empty svg for an unknown name (no crash)', () => {
    const w = mount(Icon, { props: { name: 'does-not-exist' } })
    expect(w.find('svg.icon').exists()).toBe(true)
    // Без известного имени — нет ни одного дочернего примитива.
    expect(w.find('svg').element.children.length).toBe(0)
  })
})