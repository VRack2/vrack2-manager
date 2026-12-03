import { describe, it, expect } from 'vitest'
import { StructureLayout } from './structure-layout.js'

const devices = () => ({
  a: { id: 'a', type: 'x.A', display: { row: 1, col: 2, header_bg: '#111', is_rotated: true } },
  b: { id: 'b', type: 'x.B' },
  c: { id: 'c', type: 'x.C', display: { row: -3, col: 0 } },
  d: { id: 'd', type: 'x.D', display: { row: 'oops', col: 4 } },
  e: { id: 'e', type: 'x.E', display: { row: 7.6, col: 0.4 } }
})

describe('StructureLayout', () => {
  it('reads saved cells as x=col/y=row, validating and rounding', () => {
    const pos = StructureLayout.positions(devices())
    expect(pos.a).toEqual({ x: 2, y: 1 })
    expect(pos.e).toEqual({ x: 0, y: 8 })
    expect(pos.b).toBeUndefined()
    expect(pos.c).toBeUndefined() // отрицательная строка
    expect(pos.d).toBeUndefined() // не число
  })

  it('snapshot rounds scene nodes to whole cells', () => {
    const snap = StructureLayout.snapshot([
      { id: 'a', x: 3.4, y: 2.5 },
      { id: 'b', x: 10, y: 0 }
    ])
    expect(snap).toEqual({ a: { x: 3, y: 3 }, b: { x: 10, y: 0 } })
  })

  it('apply merges cells into existing display, preserving other fields', () => {
    const src = devices()
    const out = StructureLayout.apply(src, { a: { x: 5, y: 6 }, b: { x: 0, y: 1 } })
    expect(out.a.display).toEqual({ row: 6, col: 5, header_bg: '#111', is_rotated: true })
    expect(out.a.type).toBe('x.A')
    expect(out.b.display).toEqual({ col: 0, row: 1 })
    expect(out.c.display).toEqual({ row: -3, col: 0 }) // без позиции — как было
    expect(out.d).toBe(src.d) // без позиции и без display — объект не меняется
  })

  it('apply with empty positions returns the structure unchanged', () => {
    const src = devices()
    expect(StructureLayout.apply(src, {})).toEqual(src)
  })
})
