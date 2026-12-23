<script setup>
import { computed, shallowRef } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { useMetrics } from '../../../composables/useMetrics.js'
import { DashboardMetricFeed } from '../../../stores/dashboard-metric-feed.js'
import DashboardSparkline from './DashboardSparkline.vue'
import './dashboard-metric-card.css'

// Компактная карточка одной метрики дашборда: мелкий заголовок (label||имя
// метрики), крупное текущее значение, min·max·avg по загруженным точкам и
// спарклайн истории внизу. Собственный фид и поллинг по спецификации
// резолвера ({ service, device, metric, period, container }) — ошибка одной
// карточки остаётся внутри неё и не роняет блок. Новых запросов нет: данные —
// те же точки DashboardMetricFeed. Период запроса — строка спецификации; окно
// — её же длина, если строка разбирается, иначе дефолт useMetrics (6 часов).
const props = defineProps({
  command: { type: Function, required: true },
  spec: { type: Object, required: true },
  label: { type: String, default: '' },
  tone: { type: String, default: 'ok' }
})

const { t } = useI18n()

function periodToMs(expr) {
  const m = /^now-(\d+)([mhd]):now$/i.exec(String(expr || ''))
  if (!m) return null
  const units = { m: 60000, h: 3600000, d: 86400000 }
  return units[m[2].toLowerCase()] * Number(m[1])
}

const feed = shallowRef(new DashboardMetricFeed((cmd, payload) => props.command(cmd, payload), props.spec))
const periodMs = periodToMs(props.spec && props.spec.period)
const metrics = useMetrics(periodMs ? { feed: feed.value, periodMs } : { feed: feed.value })
metrics.start()

const title = computed(() => props.label || (props.spec && props.spec.metric) || '')
const metricName = (props.spec && props.spec.metric) || ''

// Значения точек фида: { t, m: { [metric]: value|null } }; null сохраняется.
const values = computed(() =>
  metrics.state.history.map((p) => {
    const v = p && p.m ? p.m[metricName] : null
    return typeof v === 'number' && Number.isFinite(v) ? v : null
  })
)

// Текущее значение — последняя ненулевая точка; min/max/avg — по загруженным
// ненулевым точкам. Пустой фид — null, карточка показывает «—».
const stats = computed(() => {
  const nums = values.value.filter((v) => v !== null)
  if (!nums.length) return null
  let min = nums[0]
  let max = nums[0]
  let sum = 0
  for (const v of nums) {
    if (v < min) min = v
    if (v > max) max = v
    sum += v
  }
  return { current: nums[nums.length - 1], min, max, avg: sum / nums.length }
})

// Компактное форматирование: целые как есть, дробные не более 2 знаков,
// большие числа — сокращения k/M/G (12.4k, 3M).
function formatValue(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e9) return abbreviate(v / 1e9) + 'G'
  if (abs >= 1e6) return abbreviate(v / 1e6) + 'M'
  if (abs >= 1e3) return abbreviate(v / 1e3) + 'k'
  if (Number.isInteger(v)) return String(v)
  return String(Number(v.toFixed(abs >= 100 ? 1 : 2)))
}

function abbreviate(n) {
  return n.toFixed(Math.abs(n) >= 100 ? 0 : 1).replace(/\.0$/, '')
}
</script>

<template>
  <div class="dash-metric card">
    <div class="dash-metric__label" :title="title">{{ title }}</div>
    <div class="dash-metric__value" :class="{ 'dash-metric__value--empty': !stats }">
      {{ stats ? formatValue(stats.current) : '—' }}
    </div>
    <p v-if="metrics.state.error" class="dash-metric__error">
      {{ t('svc.dash.chartError') }}: {{ metrics.state.error }}
    </p>
    <div v-if="stats" class="dash-metric__stats">
      {{ t('svc.dash.min') }} {{ formatValue(stats.min) }} · {{ t('svc.dash.max') }}
      {{ formatValue(stats.max) }} · {{ t('svc.dash.avg') }} {{ formatValue(stats.avg) }}
    </div>
    <DashboardSparkline :values="values" :tone="tone" />
  </div>
</template>