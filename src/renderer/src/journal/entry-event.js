import { fmtClock, fmtDate } from '../utils/format-time.js'

// Нормализация записей журнала (строки serviceLog и logs бандла улик — один
// формат {t, l, n, type, device, port?, value}) в контракт общего виджета
// EventItem: путь services.<sid>.devices.<did>.<type[:port]>, сообщение и
// время; деревом при раскрытии уходит вся запись целиком.
export class EntryEvent {
  static message(entry) {
    const v = entry.value
    if (typeof v === 'string') return v
    if (v && typeof v === 'object' && typeof v.message === 'string') return v.message
    if (v === null || v === undefined) return ''
    return JSON.stringify(v)
  }

  // Payload при раскрытии: у типа port — value (структурные данные порта),
  // у обычных событий — trace (стек/причина); если trace ещё не пришёл
  // (несырой режим) — value.
  static payload(entry) {
    if (entry.type === 'port') return entry.value ?? null
    return entry.trace ?? entry.value ?? null
  }

  static event(entry) {
    const type = String(entry.type ?? 'log')
    return {
      id: null,
      target: entry.port ? `${type}:${entry.port}` : type,
      message: EntryEvent.message(entry),
      trace: EntryEvent.payload(entry),
      timestamp: Number(entry.t) || 0
    }
  }

  // Часы старта сжатой группы; при n>1 — диапазон до последнего и ×n.
  static metaText(entry) {
    const n = Number(entry.n) || 1
    const first = fmtClock(Number(entry.t) || 0)
    if (n <= 1) return first
    const last = fmtClock(Number(entry.l) || Number(entry.t) || 0)
    return `${first}–${last} ×${n}`
  }

  static metaTitle(entry) {
    return `${fmtDate(Number(entry.t) || 0)} ${fmtClock(Number(entry.t) || 0)}`
  }
}
