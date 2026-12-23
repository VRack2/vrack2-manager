<script setup>
import { shallowRef } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { useMetrics } from '../../../composables/useMetrics.js'
import { DashboardMetricFeed } from '../../../stores/dashboard-metric-feed.js'
import MetricsLineChart from '../../Chart/MetricsLineChart.vue'
import './dashboard-metric-chart.css'

// Один график метрики дашборда: собственный фид по спецификации резолвера
// ({ service, device, metric, period, container }) и собственный поллинг —
// ошибка одного графика остаётся внутри него и не роняет блок. Период
// запроса — строка спецификации; окно графика — её же длина, если строка
// разбирается, иначе дефолт useMetrics (6 часов).
const props = defineProps({
  command: { type: Function, required: true },
  spec: { type: Object, required: true },
  label: { type: String, default: '' }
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

const title = props.label || (props.spec && props.spec.metric) || ''
const series = [
  {
    key: (props.spec && props.spec.metric) || 'metric',
    label: title,
    color: '#ff6b4a',
    get: (p) => (p && p.m ? p.m[props.spec.metric] : null)
  }
]

function fmt(v) {
  return v === null || v === undefined ? '' : String(Math.round(v))
}
</script>

<template>
  <div class="dash-metric-chart">
    <p v-if="metrics.state.error" class="dash-metric-chart__error notice">
      {{ t('svc.dash.chartError') }}: {{ metrics.state.error }}
    </p>
    <MetricsLineChart
      v-else
      :title="title"
      :series="series"
      :data="metrics.state.history"
      :y-format="fmt"
      :period-ms="metrics.state.periodMs"
      :size="metrics.state.chartSize"
      :v-align="metrics.state.vAlign"
    />
  </div>
</template>