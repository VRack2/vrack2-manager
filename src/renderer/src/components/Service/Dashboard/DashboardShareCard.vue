<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { DashboardTypeParser } from '../../../stores/dashboard-type-parser.js'
import { DashboardValueFormat } from '../../../stores/dashboard-value-format.js'
import { DashboardCounterRate } from '../../../stores/dashboard-counter-rate.js'
import './dashboard-share-card.css'

// Карточка одного live-share: метка (label||path, решает родитель) и значение.
// Отсутствующий путь или молчащий канал — «Нет данных», не ошибка.
// Опции стандарта дашбордов: `type` (DashboardTypeParser → авто/примитивы/
// discrete/timestamp/counter/gauge), `unit` (DashboardValueFormat: bytes/ms/
// суффикс) и `weight` (визуальный акцент --major/--minor, порядок не трогает).
// Рассогласование type/данных деградирует в auto (формат по фактическому
// JSON-типу). Counter показывает среднюю скорость событий между публикациями
// render-канала («X/сек» + мелкое «последнее»); первый снимок — без скорости.
// Discrete — лампа: if (value) зелёная, иначе красная.
const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number, Boolean, Object, Array], default: null },
  type: { type: String, default: '' },
  unit: { type: String, default: '' },
  weight: { type: String, default: 'normal' }
})

const { t } = useI18n()

const parser = new DashboardTypeParser()
const parsed = computed(() => parser.parse(props.type))
const format = new DashboardValueFormat(t)

// Counter: приватная история предыдущего значения и времени его прихода.
const counter = new DashboardCounterRate()
const counterState = ref(null)
watch(
  () => props.value,
  (v) => {
    if (parsed.value.kind === 'counter') counterState.value = counter.observe(v)
  },
  { immediate: true }
)

const missing = computed(() => props.value === null || props.value === undefined)

// Нормальность gauge: значение вне порогов low/high — акцентный цвет.
function gaugeAlert(value) {
  const p = parsed.value
  if (p.kind !== 'gauge' || p.low === null || p.high === null) return false
  return value < p.low || value > p.high
}

// Число с unit (bytes/ms/суффикс) либо авто-формат по фактическому типу.
function displayNumber(value) {
  const withUnit = format.number(value, props.unit)
  return withUnit !== null ? withUnit : format.auto(value)
}

const display = computed(() => {
  if (missing.value) return { text: null, note: null, alert: false, lamp: null }
  const kind = parsed.value.kind
  const value = props.value

  if (kind === 'discrete') {
    return { text: displayNumber(value), note: null, alert: false, lamp: value ? 'on' : 'off' }
  }

  if (kind === 'counter') {
    const state = counterState.value
    if (state && state.rate !== null) {
      return {
        text: t('svc.dash.perSec', { value: format.number(state.rate) }),
        note: t('svc.dash.lastValue', { value: displayNumber(state.last) }),
        alert: false,
        lamp: null
      }
    }
    // Первый снимок (или скорость не вычислима) — показываем само значение.
    return { text: displayNumber(value), note: null, alert: false, lamp: null }
  }

  if (kind === 'timestamp') {
    const relative = format.relativeTime(value)
    if (relative !== null) return { text: relative, note: null, alert: false, lamp: null }
    return { text: format.auto(value), note: null, alert: false, lamp: null }
  }

  if (kind === 'gauge') {
    return { text: displayNumber(value), note: null, alert: gaugeAlert(value), lamp: null }
  }

  // auto/примитивы/контейнеры: формат по фактическому JSON-типу; unit — суффикс.
  return { text: displayNumber(value), note: null, alert: false, lamp: null }
})

const rootClass = computed(() => ({
  'dash-share--missing': missing.value,
  'dash-share--major': props.weight === 'major',
  'dash-share--minor': props.weight === 'minor'
}))
</script>

<template>
  <div class="dash-share card" :class="rootClass">
    <div class="dash-share__label">{{ label }}</div>
    <div class="dash-share__value" :class="{ 'dash-share__value--alert': display.alert }">
      <span
        v-if="display.lamp !== null"
        class="dash-share__lamp"
        :class="{ 'dash-share__lamp--on': display.lamp === 'on' }"
      />
      {{ missing ? t('svc.dash.noData') : display.text }}
    </div>
    <div v-if="display.note" class="dash-share__note">{{ display.note }}</div>
  </div>
</template>