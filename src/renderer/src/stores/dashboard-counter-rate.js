// Приватная логика counter-share: хранение предыдущего значения кумулятивного
// счётчика и времени его прихода; средняя скорость событий — дельта между
// предыдущим и текущим значением, делённая на время между публикациями
// render-канала. Первый снимок — скорости нет (rate null). Нечисловые значения
// историю не трогают; dt ≤ 0 (часы назад/та же миллисекунда) — rate null.
export class DashboardCounterRate {
  constructor() {
    this.prevValue = null
    this.prevTime = null
  }

  // Возвращает { rate, last }: rate — средняя скорость (событий/сек) между
  // предыдущим и текущим наблюдением или null, если она ещё не вычислима;
  // last — текущее значение.
  observe(value, now = Date.now()) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return { rate: null, last: value }
    let rate = null
    if (this.prevValue !== null && this.prevTime !== null) {
      const dt = (now - this.prevTime) / 1000
      if (dt > 0) rate = (value - this.prevValue) / dt
    }
    this.prevValue = value
    this.prevTime = now
    return { rate, last: value }
  }

  reset() {
    this.prevValue = null
    this.prevTime = null
  }
}