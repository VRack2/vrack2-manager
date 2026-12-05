<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import MetricsLineChart from '../../Chart/MetricsLineChart.vue'
import './ai-verify-evidence-metrics.css'

// Метрики-зеркала бандла: на каждую релевантную метрику — штатный график
// системы с исторической осью времени (endAt = последняя точка снимка).
const props = defineProps({
  metrics: { type: Object, required: true },
  period: { type: String, default: '' }
})

const { t } = useI18n()

const entries = computed(() =>
  Object.entries(props.metrics || {}).map(([key, m]) => {
    const data = (m && Array.isArray(m.rows) ? m.rows : []).map((r) => ({ t: r.time, value: r.value }))
    return {
      key,
      meta: m,
      title: key + (m && m.func ? ` (${m.func})` : ''),
      data,
      periodMs: periodMsOf(props.period),
      endAt: data.length ? Math.max(...data.map((r) => r.t)) : null
    }
  })
)

function periodMsOf(win) {
  const m = /now-(\d+)([smhd])/.exec(String(win || ''))
  if (!m) return 3600000
  const unit = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2]]
  return Number(m[1]) * unit
}

function yFmt(v) {
  return String(Math.round(Number(v) * 100) / 100)
}
</script>

<template>
  <div class="ai-evm">
    <div v-for="m in entries" :key="m.key" class="ai-evm__chart">
      <MetricsLineChart
        v-if="m.meta.relevant && m.data.length"
        :title="m.title"
        :series="[{ key: 'v', label: m.meta.func || 'value', color: '#38bdf8', get: (p) => p.value }]"
        :data="m.data"
        :y-format="yFmt"
        :period-ms="m.periodMs"
        :end-at="m.endAt"
        size="low"
      />
      <p v-else class="ai-evm__nodata">{{ m.key }}: {{ t('svc.ai.noMetricData') }}</p>
    </div>
  </div>
</template>
