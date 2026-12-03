// Производные величины над сырыми `serviceLogStats` (формат vrack2).
// Сырые данные содержат только отправителей бакета (`[device, byType]`);
// всё, что нужно виджету — итоги бакета, разбивки по типам, итоги легенды и
// ранжированные отправители — считается здесь, виджет остаётся рендерером.
import { EVENT_TYPES } from './journal-palette.js'

/** Сумма счётчиков по типам в карте `byType`. */
export const typeTotal = (byType) => EVENT_TYPES.reduce((sum, t) => sum + (byType[t] ?? 0), 0)

/** Всего записей в бакете (сумма по отправителям). */
export const bucketTotal = (b) => b.senders.reduce((sum, s) => sum + typeTotal(s.byType), 0)

/** Итоги по типам для бакета (через всех отправителей). */
export const bucketByType = (b) => {
  const out = {}
  for (const s of b.senders) {
    for (const t of EVENT_TYPES) {
      const v = s.byType[t] ?? 0
      if (v) out[t] = (out[t] ?? 0) + v
    }
  }
  return out
}

/** Типы событий с ненулевым количеством в `byType`, в каноническом порядке. */
export const byTypeKeys = (byType) => EVENT_TYPES.filter((t) => (byType[t] ?? 0) > 0)

/** Глобальные итоги по типам по всем бакетам (для легенды). */
export const globalTotals = (stats) => {
  const out = {}
  for (const b of stats.buckets) {
    for (const t of EVENT_TYPES) {
      const v = b.senders.reduce((sum, s) => sum + (s.byType[t] ?? 0), 0)
      if (v) out[t] = (out[t] ?? 0) + v
    }
  }
  return out
}

/**
 * Глобальные итоги по устройствам по всем бакетам с разбивкой по типам,
 * отсортированные по убыванию общего количества.
 */
export const globalSenders = (stats) => {
  const map = new Map()
  for (const b of stats.buckets) {
    for (const s of b.senders) {
      const cur = map.get(s.device) ?? {}
      for (const t of EVENT_TYPES) {
        const v = s.byType[t] ?? 0
        if (v) cur[t] = (cur[t] ?? 0) + v
      }
      map.set(s.device, cur)
    }
  }
  return [...map.entries()]
    .map(([device, byType]) => ({ device, byType, total: typeTotal(byType) }))
    .sort((a, b) => b.total - a.total)
}
