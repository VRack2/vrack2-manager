<script setup>
import { computed, watch, onMounted } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { useMetrics } from '../../../composables/useMetrics.js'
import { ServiceMetricsFeed } from '../../../stores/service-metrics-feed.js'
import ChartToolbar from '../../Chart/ChartToolbar.vue'
import MetricsLineChart from '../../Chart/MetricsLineChart.vue'
import { fmtMB } from '../../../utils/fmt-mb.js'
import './service-metrics-panel.css'

// График потребления памяти процесса сервиса (serviceDeviceMetric, worker::<sid>).
// Пусто, пока сервис остановлен.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true },
  title: { type: String, required: true },
  run: { type: Boolean, required: true },
  isolated: { type: Boolean, default: false }
})

const { t } = useI18n()
const feed = new ServiceMetricsFeed((cmd, payload) => props.command(cmd, payload), {
  sid: props.sid,
  isolated: props.isolated
})
const { state, start, stop, setPeriod, setIntervalMs, setChartSize, setVAlign } = useMetrics({ feed })

const series = computed(() => {
  const list = []
  if (props.isolated) {
    list.push({ key: 'rss', label: 'memory.rss', color: '#ff6b4a', get: (p) => p.memory.rss })
  }
  list.push(
    { key: 'heapTotal', label: 'memory.heaptotal', color: '#ffb199', get: (p) => p.memory.heapTotal },
    { key: 'heapUsed', label: 'memory.heapused', color: '#d946ef', get: (p) => p.memory.heapUsed },
    { key: 'external', label: 'memory.external', color: '#fde047', get: (p) => p.memory.external },
    { key: 'arrayBuffers', label: 'memory.arraybuffers', color: '#38bdf8', get: (p) => p.memory.arrayBuffers }
  )
  return list
})

onMounted(() => {
  if (props.run) start()
})

watch(
  () => props.run,
  (run) => {
    if (run) start()
    else stop()
  }
)
</script>

<template>
  <section class="svc-metrics">
    <ChartToolbar
      v-if="run"
      :period-ms="state.periodMs"
      :interval-ms="state.intervalMs"
      :size="state.chartSize"
      :v-align="state.vAlign"
      @update:period="setPeriod"
      @update:interval="setIntervalMs"
      @update:size="setChartSize"
      @update:valign="setVAlign"
    />
    <p v-if="!run" class="notice">{{ t('svc.metricsStopped') }}</p>
    <p v-else-if="state.error" class="notice">
      {{ t('home.metricsError') }}: {{ state.error }}
    </p>
    <div v-else class="svc-metrics__chart">
      <div v-if="!state.history.length" class="notice">{{ t('home.metricsWaiting') }}</div>
      <MetricsLineChart
        :title="title"
        :series="series"
        :data="state.history"
        :y-format="fmtMB"
        :period-ms="state.periodMs"
        :size="state.chartSize"
        :v-align="state.vAlign"
      />
    </div>
  </section>
</template>
