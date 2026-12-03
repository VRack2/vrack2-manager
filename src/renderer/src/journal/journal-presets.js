// Пресеты журнала сервиса: пресет задаёт только период — размер бакета
// подбирается динамически, чтобы в период помещалось ~TARGET_BUCKETS бакетов.
const MINUTE = 60000
const HOUR = 3600000
const DAY = 86400000
const WEEK = 7 * DAY

export const PRESETS = [
  { value: '1h', label: '1h', period: 'now-1h:now', since: 'now-1h', span: HOUR },
  { value: '24h', label: '24h', period: 'now-24h:now', since: 'now-24h', span: 24 * HOUR },
  { value: '7d', label: '7d', period: 'now-7d:now', since: 'now-7d', span: 7 * DAY },
  { value: '30d', label: '30d', period: 'now-30d:now', since: 'now-30d', span: 30 * DAY }
]

export const LIMITS = [50, 100, 200, 500, 1000]

// Сколько бакетов помещаем в период независимо от его длины.
export const TARGET_BUCKETS = 10

// «Круглые» размеры бакетов: сервер принимает произвольный интервал, но
// круглые шаги читабельнее на осях графика.
export const INTERVAL_STEPS = [
  { interval: '5m', ms: 5 * MINUTE },
  { interval: '10m', ms: 10 * MINUTE },
  { interval: '15m', ms: 15 * MINUTE },
  { interval: '30m', ms: 30 * MINUTE },
  { interval: '1h', ms: HOUR },
  { interval: '2h', ms: 2 * HOUR },
  { interval: '3h', ms: 3 * HOUR },
  { interval: '6h', ms: 6 * HOUR },
  { interval: '12h', ms: 12 * HOUR },
  { interval: '1d', ms: DAY },
  { interval: '2d', ms: 2 * DAY },
  { interval: '3d', ms: 3 * DAY },
  { interval: '1w', ms: WEEK }
]

// Минимальное отклонение числа бакетов от цели; при равенстве берётся более
// крупный шаг (он идёт раньше в порядке сравнения только при строгом <).
export const pickInterval = (spanMs) => {
  let best = INTERVAL_STEPS[0]
  let bestScore = Math.abs(spanMs / best.ms - TARGET_BUCKETS)
  for (const step of INTERVAL_STEPS.slice(1)) {
    const score = Math.abs(spanMs / step.ms - TARGET_BUCKETS)
    if (score < bestScore) {
      best = step
      bestScore = score
    }
  }
  return best.interval
}

// Окно журнала сужается brush'ем, поэтому выбирается более широкая выборка.
export const BUCKET_FETCH_LIMIT = 1000
