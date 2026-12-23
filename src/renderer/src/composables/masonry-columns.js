/*
 * Раскладка блоков «в самую короткую колонку»: порядок элементов сохраняется,
 * первый круг заполняет колонки строго 1..N, дальше каждый элемент идёт в
 * колонку с минимальной суммарной высотой; при равенстве высот — в колонку с
 * меньшим числом элементов (иначе при нулевых высотах всё слипалось бы в
 * первую колонку). Высоты берутся через measure() — в UI это offsetHeight
 * карточки, в тестах подставляется напрямую.
 */
export class MasonryColumns {
  constructor(measure = (el) => (el && el.offsetHeight) || 0) {
    this.measure = measure
  }

  // items — элементы в исходном порядке (допускаются null: высота считается
  // нулевой). Возвращает массив массивов — элементы по колонкам.
  layout(items, columnCount) {
    const n = Math.max(1, columnCount | 0)
    const cols = Array.from({ length: n }, () => ({ items: [], height: 0 }))
    for (const item of items) {
      let target = 0
      if (cols.every((c) => c.items.length > 0)) {
        for (let i = 1; i < n; i++) {
          if (
            cols[i].height < cols[target].height ||
            (cols[i].height === cols[target].height && cols[i].items.length < cols[target].items.length)
          ) {
            target = i
          }
        }
      } else {
        // Первый круг: строго в первую свободную колонку (1→2→3).
        target = cols.findIndex((c) => c.items.length === 0)
      }
      cols[target].items.push(item)
      cols[target].height += this.measure(item) || 0
    }
    return cols.map((c) => c.items)
  }
}