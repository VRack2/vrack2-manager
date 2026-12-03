<script setup>
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import { useMetrics } from '../../composables/useMetrics.js'
import { DeviceMetricsFeed } from '../../stores/device-metrics-feed.js'
import ChartToolbar from './ChartToolbar.vue'
import MetricsLineChart from './MetricsLineChart.vue'
import './metrics-chart-deck.css'

// Дека графика набора метрик одного устройства: тулбар периода/обновления,
// уведомления и линейный график. Переиспользуется вкладкой «Метрики» и
// карточкой прикреплённого набора в консоли. Поллинг живёт здесь: пустой
// набор — пауза и очистка, непустой — старт/освежение при смене набора.
const props = defineProps({
  command: { type: Function, required: true },
  service: { type: String, required: true },
  device: { type: String, required: true },
  metrics: { type: Array, default: () => [] },
})

const { t } = useI18n()

const feed = shallowRef(new DeviceMetricsFeed((cmd, payload) => props.command(cmd, payload), props.service, props.device))
const { state, start, stop, refresh, setPeriod, setIntervalMs, setChartSize, setVAlign } = useMetrics({ feed: feed.value })

const COLORS = ['#ff6b4a', '#38bdf8', '#46c98a', '#f5a623', '#d946ef', '#a3e635', '#e879f9', '#22d3ee']

const series = computed(() =>
  props.metrics.map((name, i) => ({
    key: name,
    label: name,
    color: COLORS[i % COLORS.length],
    get: (p) => (p.m ? p.m[name] : null),
  }))
)

watch(
  () => props.metrics,
  (names) => {
    feed.value.setMetrics(names)
    if (!names.length) {
      stop()
      state.history = []
      state.error = null
      return
    }
    if (!state.running) start()
    else refresh()
  },
  { immediate: true }
)

function fmt(v) {
  return v === null || v === undefined ? '' : String(Math.round(v))
}
</script>

<template>
  <div class="metrics-deck">
    <ChartToolbar
      :period-ms="state.periodMs"
      :interval-ms="state.intervalMs"
      :size="state.chartSize"
      :v-align="state.vAlign"
      @update:period="setPeriod"
      @update:interval="setIntervalMs"
      @update:size="setChartSize"
      @update:valign="setVAlign"
    />

    <div v-if="state.error" class="metrics-deck__notice">{{ t('home.metricsError') }}: {{ state.error }}</div>
    <div v-else-if="metrics.length && state.running && !state.history.length" class="metrics-deck__notice">
      {{ t('home.metricsWaiting') }}
    </div>

    <MetricsLineChart
      v-if="metrics.length"
      :series="series"
      :data="state.history"
      :y-format="fmt"
      :period-ms="state.periodMs"
      :size="state.chartSize"
      :v-align="state.vAlign"
    />
    <p v-else class="metrics-deck__empty">{{ t('svc.metricPick') }}</p>
  </div>
</template>
