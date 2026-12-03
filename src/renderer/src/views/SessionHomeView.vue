<script setup>
import { inject, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import { useMetrics } from '../composables/useMetrics.js'
import { SystemMetricsFeed } from '../stores/system-metrics-feed.js'
import ServerInfoPanel from '../components/Server/ServerInfoPanel.vue'
import ChartToolbar from '../components/Chart/ChartToolbar.vue'
import MetricsLineChart from '../components/Chart/MetricsLineChart.vue'
import { fmtMB } from '../utils/fmt-mb.js'
import { fmtTraffic } from '../utils/fmt-traffic.js'
import '../components/Server/server.css'

// Страница «Сервер»: системная информация + графики мониторинга.
const session = inject('session')
const { t } = useI18n()
const { state, start, stop, setPeriod, setIntervalMs, setChartSize, setVAlign } = useMetrics({
  feed: new SystemMetricsFeed((cmd, payload) => session.command(cmd, payload))
})

onMounted(start)
onBeforeUnmount(stop)

const memorySeries = [
  { key: 'rss', label: 'memory.rss', color: '#ff6b4a', get: (p) => p.memory.rss },
  { key: 'heapTotal', label: 'memory.heaptotal', color: '#ffb199', get: (p) => p.memory.heapTotal },
  { key: 'heapUsed', label: 'memory.heapused', color: '#d946ef', get: (p) => p.memory.heapUsed },
  { key: 'external', label: 'memory.external', color: '#fde047', get: (p) => p.memory.external },
  { key: 'arrayBuffers', label: 'memory.arraybuffers', color: '#38bdf8', get: (p) => p.memory.arrayBuffers }
]

const trafficSeries = [
  { key: 'send', label: 'byte.send', color: '#ff6b4a', get: (p) => p.bytes.send },
  { key: 'receive', label: 'byte.receive', color: '#ffb199', get: (p) => p.bytes.receive }
]
</script>

<template>
  <div class="srv-page">
    <div class="srv-page__grid">
      <ServerInfoPanel :info="session.state.systemInfo" />
      <div class="srv-metrics">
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
        <div v-if="state.error" class="notice">
          {{ t('home.metricsError') }}: {{ state.error }}
        </div>
        <div v-else-if="state.running && !state.history.length" class="notice">
          {{ t('home.metricsWaiting') }}
        </div>
        <MetricsLineChart
          :title="t('home.chartMemory')"
          :series="memorySeries"
          :data="state.history"
          :y-format="fmtMB"
          :period-ms="state.periodMs"
          :size="state.chartSize"
          :v-align="state.vAlign"
        />
        <MetricsLineChart
          :title="t('home.chartTraffic')"
          :series="trafficSeries"
          :data="state.history"
          :y-format="fmtTraffic"
          :period-ms="state.periodMs"
          :size="state.chartSize"
          :v-align="state.vAlign"
        />
      </div>
    </div>
  </div>
</template>