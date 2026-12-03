// Общие форматтеры дат/времени (журнал сервиса, графики, лента событий).
// Все входные значения — epoch в миллисекундах.
export const pad2 = (n) => String(n).padStart(2, '0')
export const pad3 = (n) => String(n).padStart(3, '0')

/** Компактный день: "dd.mm". */
export const dayLabel = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}`
}

/** Компактные часы: "HH:MM". */
export const hmLabel = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

/** Часы с секундами: "HH:MM:SS". */
export const hmsLabel = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

/** "dd.mm.yyyy". */
export const fmtDate = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`
}

/** "HH:MM:SS.mmm". */
export const fmtClock = (ms) => {
  const d = new Date(ms)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`
}

/**
 * Компактная подпись окна [t, e): диапазон дней для span'ов от двух дней,
 * один день для суточного бакета, часовые границы для подсуточных бакетов
 * внутри дня, иначе день+часы с обеих сторон.
 */
export const formatRange = (t, e) => {
  const span = e - t
  const day = 86400000
  if (span >= 2 * day) return `${dayLabel(t)} – ${dayLabel(e)}`
  if (span >= day) return dayLabel(t)
  const sameDay = new Date(t).getDate() === new Date(e).getDate()
  if (sameDay) return `${hmLabel(t)}–${hmLabel(e)}`
  return `${dayLabel(t)} ${hmLabel(t)} – ${dayLabel(e)} ${hmLabel(e)}`
}
