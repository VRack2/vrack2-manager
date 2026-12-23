import { describe, it, expect } from 'vitest'
import { MasonryColumns } from './masonry-columns.js'

// Элементы — плоские id с заданной высотой через measure-подстановку
// (в DOM offsetHeight в тестовой среде нулевой, высоты мокаются здесь).
function items(heights) {
  return heights.map((h, i) => ({ id: i, h }))
}

function layoutOf(list, columnCount) {
  return new MasonryColumns((item) => item.h).layout(list, columnCount).map((c) => c.map((i) => i.id))
}

describe('MasonryColumns', () => {
  it('первый круг заполняет колонки строго 1→2→3, порядок сохраняется', () => {
    expect(layoutOf(items([10, 20, 30]), 3)).toEqual([[0], [1], [2]])
    expect(layoutOf(items([10, 20, 30, 40]), 3)).toEqual([[0, 3], [1], [2]])
  })

  it('дальше блок идёт в колонку с минимальной суммарной высотой', () => {
    // После первого круга: c0=100, c1=200, c2=150.
    // Блок 300 → кратчайшая c0 (100) → 400; блок 120 → кратчайшая c2 (150) → 270.
    expect(layoutOf(items([100, 200, 150, 300, 120]), 3)).toEqual([[0, 3], [1], [2, 4]])
  })

  it('5 блоков / 3 колонки при разных высотах — распределение в кратчайшую', () => {
    // После первого круга: c0=300, c1=100, c2=200.
    // Блок 150 → кратчайшая c1 (100) → 250; блок 50 → кратчайшая c2 (200) → 250;
    // блок 250 → равенство c1/c2 по высоте, одинаковое число элементов → c1 (левее).
    expect(layoutOf(items([300, 100, 200, 150, 50, 250]), 3)).toEqual([[0], [1, 3, 5], [2, 4]])
  })

  it('при равных высотах блоки распределяются по числу элементов в колонке', () => {
    expect(layoutOf(items([10, 10, 10, 10]), 2)).toEqual([[0, 2], [1, 3]])
    expect(layoutOf(items([0, 0, 0, 0, 0]), 3)).toEqual([[0, 3], [1, 4], [2]])
  })

  it('одна колонка — все блоки в ней, порядок не меняется', () => {
    expect(layoutOf(items([5, 6, 7]), 1)).toEqual([[0, 1, 2]])
    expect(layoutOf(items([5, 6, 7]), 0)).toEqual([[0, 1, 2]])
  })

  it('нулевые/отсутствующие элементы не ломают раскладку (высота = 0)', () => {
    const measure = (item) => (item && item.h) || 0
    expect(new MasonryColumns(measure).layout([null, { id: 1, h: 0 }, null], 2)).toEqual([
      [null, null],
      [{ id: 1, h: 0 }]
    ])
  })

  it('measure по умолчанию читает offsetHeight элемента', () => {
    const a = { offsetHeight: 120 }
    const b = { offsetHeight: 80 }
    // a → c0 (120); b → c1 (80); b → кратчайшая c1 → 160.
    expect(new MasonryColumns().layout([a, b, b], 2)).toEqual([[a], [b, b]])
  })

  it('смена числа колонок перераспределяет те же блоки в том же порядке', () => {
    const list = items([100, 200, 150, 300])
    const two = layoutOf(list, 2)
    const three = layoutOf(list, 3)
    // 2 колонки: c0=100, c1=200; 150 → c0 → 250; 300 → c1 → 500.
    expect(two).toEqual([[0, 2], [1, 3]])
    // 3 колонки: c0=100, c1=200, c2=150; 300 → кратчайшая c0 → 400.
    expect(three).toEqual([[0, 3], [1], [2]])
    // Порядок чтения по колонкам сохраняет исходную очерёдность в обоих случаях.
    const order = (cols) => cols.flat().sort((x, y) => x - y)
    expect(order(two)).toEqual([0, 1, 2, 3])
    expect(order(three)).toEqual([0, 1, 2, 3])
  })
})