// Нормализация ответов команд vrack2 к формам данных виджетов журнала:
//
//  - `serviceLogStats` -> { period: {start, end}, interval, total, buckets: [{t, e, senders}] }
//  - `serviceLog`      -> { enabled, entries: {count, captions, rows}, total, dropped }
//
// Принимаются оба формата (плоские `start/end` бакеты и `t/e`, массив `entries`
// и `{rows}`), поэтому виджеты не зависят от формата передачи.

/** Идентичность строки журнала: дедупликация при слиянии и состояние раскрытия. */
export const entryKey = (e) => `${e.t}|${e.l}|${e.device}|${e.type}|${e.port ?? ''}`

/** Строки ответа `serviceLog` в обоих форматах передачи. */
export const logRows = (raw) => {
  const entries = (raw || {}).entries
  if (Array.isArray(entries)) return entries
  return (entries && entries.rows) || []
}

export const normalizeStats = (raw) => {
  const r = raw || {}
  const period = r.period || {
    start: r.start ?? 0,
    end: r.end ?? 0
  }
  // Сервер выравнивает бакеты по границам интервала: крайние бакеты вылезают
  // за запрошенное окно (последний заканчивается в будущем). Обрезаем их по
  // границам периода — иначе brush справа выделяет «будущее» вместо свежих
  // данных, а тултипы и подписи показывают время за пределами now.
  const bounded = period.end > period.start
  const buckets = (r.buckets || [])
    .map((b) => {
      const t = b.t ?? b.start ?? 0
      const e = b.e ?? b.end ?? 0
      return {
        t: bounded ? Math.max(t, period.start) : t,
        e: bounded ? Math.min(e, period.end) : e,
        senders: (b.senders || []).map((s) => ({
          device: s.device,
          byType: s.byType || {}
        }))
      }
    })
    .filter((b) => b.e > b.t)
  return {
    period,
    interval: r.interval || '',
    total: r.total || 0,
    buckets
  }
}

export const normalizeLog = (raw) => {
  const r = raw || {}
  const entries = r.entries
  const rows = logRows(r)
  const count = entries && typeof entries.count === 'number' ? entries.count : rows.length
  return {
    enabled: !!r.enabled,
    entries: {
      count,
      captions: (entries && entries.captions) || ['t', 'l', 'n', 'type', 'device', 'port', 'value'],
      rows
    },
    total: r.total || 0,
    dropped: r.dropped || 0
  }
}

/**
 * Слияние параллельных ответов `serviceLog` по типам (API принимает один тип
 * за вызов): дедупликация по идентичности строк, сортировка по возрастанию
 * и сохранение первых `limit` строк.
 */
export const mergeLogs = (results, limit) => {
  const seen = new Map()
  for (const r of results) {
    for (const e of logRows(r)) seen.set(entryKey(e), e)
  }
  const merged = [...seen.values()].sort((a, b) => a.t - b.t || a.l - b.l)
  return { ...(results[0] || {}), entries: merged.slice(0, limit) }
}

/**
 * Клиентское сужение журнала: серверный `serviceLog` не всегда фильтрует по
 * абсолютному окну [t, e) и по устройству, поэтому фильтр применяется здесь,
 * сохраняются последние `limit` строк.
 */
export const filterJournal = (jRaw, { window: jw = null, device = '', limit = 50 } = {}) => {
  if (!jRaw.entries.rows.length) return jRaw
  const rows = jRaw.entries.rows
    .filter((e) => {
      if (jw && (e.t < jw.t || e.t >= jw.e)) return false
      if (device && e.device !== device) return false
      return true
    })
    .slice(-limit)
  return {
    ...jRaw,
    entries: { ...jRaw.entries, rows, count: rows.length }
  }
}
