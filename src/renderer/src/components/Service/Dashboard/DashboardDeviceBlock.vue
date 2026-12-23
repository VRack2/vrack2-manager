<script setup>
import { computed } from 'vue'
import { DashboardMetricResolver } from '../../../stores/dashboard-metric-resolver.js'
import DashboardShareCard from './DashboardShareCard.vue'
import DashboardMetricCard from './DashboardMetricCard.vue'
import './dashboard-device-block.css'

// Карточка блока одного устройства дашборда: заголовок (title||id), muted-строка
// «id · тип устройства», карточки live-shares и компактные карточки метрик по
// спецификациям резолвера. Гашение (dimmed) решает родитель по зеркалам
// состояния сервиса — здесь только класс. Тон спарклайна метрик чередуется по
// индексу (ok/accent).
const props = defineProps({
  block: { type: Object, required: true },
  sid: { type: String, required: true },
  shares: { type: Object, default: null },
  dimmed: { type: Boolean, default: false },
  type: { type: String, default: '' },
  command: { type: Function, required: true }
})

const resolver = new DashboardMetricResolver()

const title = computed(() => {
  const t = props.block && props.block.title
  return (typeof t === 'string' && t.trim()) || (props.block && props.block.id) || ''
})

// Мелкая строка под заголовком: реальный id блока · тип устройства из структуры
// сервиса. Без типа (сервис остановлен/структура не загружена) — только id.
const metaLine = computed(() => {
  const id = (props.block && props.block.id) || ''
  const type = typeof props.type === 'string' ? props.type.trim() : ''
  return type ? `${id} · ${type}` : id
})

// Только пути-строки: кривая запись shares игнорируется.
const shareList = computed(() => {
  const list = props.block && Array.isArray(props.block.shares) ? props.block.shares : []
  return list.filter((s) => s && typeof s.path === 'string' && s.path)
})

// Спецификации графика — порядок совпадает с block.metrics (метки индексируются).
const metricSpecs = computed(() => resolver.resolveBlock(props.sid, props.block))
const metricLabels = computed(() => {
  const list = props.block && Array.isArray(props.block.metrics) ? props.block.metrics : []
  return list.map((m) => {
    if (!m || typeof m !== 'object') return ''
    if (typeof m.label === 'string' && m.label) return m.label
    return typeof m.metric === 'string' ? m.metric : ''
  })
})

function shareValue(path) {
  return props.shares ? props.shares.value(props.block.id, path) : null
}
</script>

<template>
  <section class="dash-block card" :class="{ 'dash-block--dimmed': dimmed }">
    <header class="dash-block__head">
      <h2 class="dash-block__title">{{ title }}</h2>
    </header>
    <p v-if="metaLine" class="dash-block__meta">{{ metaLine }}</p>

    <div v-if="shareList.length" class="dash-block__shares">
      <DashboardShareCard
        v-for="s in shareList"
        :key="s.path"
        :label="s.label || s.path"
        :value="shareValue(s.path)"
      />
    </div>

    <div v-if="metricSpecs.length" class="dash-block__metrics">
      <DashboardMetricCard
        v-for="(spec, i) in metricSpecs"
        :key="spec.service + '/' + spec.device + '/' + spec.metric"
        :command="command"
        :spec="spec"
        :label="metricLabels[i] || ''"
        :tone="i % 2 === 0 ? 'ok' : 'accent'"
      />
    </div>
  </section>
</template>