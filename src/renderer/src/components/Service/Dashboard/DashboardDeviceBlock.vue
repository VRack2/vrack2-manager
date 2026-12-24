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
// Опции стандарта: weight блока (проп weight) задаётся всем его элементам,
// weight элемента переопределяет; невалидный — normal. type/unit элементов
// пробрасываются в карточки shares и метрик. Вес блока также задаёт глобальную
// рамку карточки: major — светлее (color-mix --border с --text), minor —
// тусклее (color-mix с transparent); normal/без веса — базовый --border.
const props = defineProps({
  block: { type: Object, required: true },
  sid: { type: String, required: true },
  shares: { type: Object, default: null },
  dimmed: { type: Boolean, default: false },
  type: { type: String, default: '' },
  weight: { type: String, default: '' },
  command: { type: Function, required: true }
})

const resolver = new DashboardMetricResolver()

const WEIGHTS = new Set(['major', 'normal', 'minor'])

// Резолв веса: элемент переопределяет блок; невалидное значение — normal.
function resolveWeight(item) {
  for (const w of [item && item.weight, props.weight]) {
    if (typeof w === 'string' && WEIGHTS.has(w)) return w
  }
  return 'normal'
}

// Опциональные строки стандарта (type/unit): всё остальное — пустая строка.
function stringOption(value) {
  return typeof value === 'string' ? value : ''
}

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

// Опции метрик (type/unit/weight) — тот же порядок, что metricSpecs/метки.
const metricOptions = computed(() => {
  const list = props.block && Array.isArray(props.block.metrics) ? props.block.metrics : []
  return metricSpecs.value.map((_, i) => {
    const m = list[i] && typeof list[i] === 'object' ? list[i] : {}
    return { type: stringOption(m.type), unit: stringOption(m.unit), weight: resolveWeight(m) }
  })
})

function shareValue(path) {
  return props.shares ? props.shares.value(props.block.id, path) : null
}

// Weight-класс корневой карточки: major/minor по проп-весу блока; normal и
// любое другое значение — базовый бордер (класса нет).
const rootClass = computed(() => ({
  'dash-block--dimmed': props.dimmed,
  'dash-block--major': props.weight === 'major',
  'dash-block--minor': props.weight === 'minor'
}))
</script>

<template>
  <section class="dash-block card" :class="rootClass">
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
        :type="stringOption(s.type)"
        :unit="stringOption(s.unit)"
        :weight="resolveWeight(s)"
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
        :type="metricOptions[i].type"
        :unit="metricOptions[i].unit"
        :weight="metricOptions[i].weight"
      />
    </div>
  </section>
</template>