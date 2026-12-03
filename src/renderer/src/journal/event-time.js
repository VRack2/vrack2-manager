// Компактная calendar-подпись времени события («Сегодня, в 14:23»).
import { hmLabel, fmtDate } from '../utils/format-time.js'

const DAY = 86400000

const startOfDay = (ms) => {
  const d = new Date(ms)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export const eventTime = (ms) => {
  const clock = hmLabel(ms)
  const diffDays = Math.round((startOfDay(Date.now()) - startOfDay(ms)) / DAY)
  if (diffDays === 0) return `Сегодня, в ${clock}`
  if (diffDays === 1) return `Вчера, в ${clock}`
  return `${fmtDate(ms)}, ${clock}`
}
