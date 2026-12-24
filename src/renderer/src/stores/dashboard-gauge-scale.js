// Расчёт позиций gauge-шкалы для дашборда. Шкала — отрезок min..max; зона
// нормы — отрезок low..high внутри неё. Все результаты — проценты ширины
// трека (виджеты применяют их как left/width в стилях). Выход значения за
// min/max — clip по краю шкалы плюс флаг out; порогов нет (low/high null) —
// normZone возвращает null.
export class DashboardGaugeScale {
  // Маркер значения: { left, width, right } в %, out — значение вне min..max.
  fill(value, min, max) {
    if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) {
      return { left: 0, width: 0, right: 0, out: false }
    }
    const out = value < min || value > max
    const clamped = Math.min(Math.max(value, min), max)
    const span = max - min
    const left = span > 0 ? ((clamped - min) / span) * 100 : 0
    return { left, width: 0, right: left, out }
  }

  // Зона нормы low..high как сегмент шкалы min..max: { left, width } в %,
  // clip по краям шкалы; null — пороги не заданы или шкала вырождена.
  normZone(low, high, min, max) {
    if (low === null || high === null) return null
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null
    const span = max - min
    if (span <= 0) return null
    const left = Math.min(Math.max(((low - min) / span) * 100, 0), 100)
    const right = Math.min(Math.max(((high - min) / span) * 100, 0), 100)
    return { left, width: Math.max(right - left, 0) }
  }

  // Позиция одного порога на шкале min..max в % (clip по краям);
  // null — порог или шкала нечисловые, шкала вырождена.
  threshold(value, min, max) {
    if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return null
    const span = max - min
    if (span <= 0) return null
    return Math.min(Math.max(((value - min) / span) * 100, 0), 100)
  }
}