<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { DashboardTypeParser } from '../../../stores/dashboard-type-parser.js'
import { DashboardGaugeScale } from '../../../stores/dashboard-gauge-scale.js'
import { DashboardValueFormat } from '../../../stores/dashboard-value-format.js'
import { DashboardContainerFormat } from '../../../stores/dashboard-container-format.js'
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
// Gauge — под числом мини-шкала min..max: сегмент нормы low..high и маркер
// значения (DashboardGaugeScale); вне нормы шкала красная, за min/max маркер
// прижат к краю. Discrete — лампа: if (value) зелёная, иначе красная. Контейнеры
// (Array/Record/объектный литерал) — список строк по внутреннему типу
// (DashboardContainerFormat): максимум 4 строки, остаток «… ещё N»; при
// несоответствии значения типу — деградация в auto.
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
const containerFormat = new DashboardContainerFormat(format, t)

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

// Контейнерный тип: строки по внутреннему типу или null (не контейнер либо
// значение не совпало с типом — тогда рендерится auto-ветка).
const container = computed(() => {
  if (missing.value) return null
  const kind = parsed.value.kind
  if (kind !== 'array' && kind !== 'record' && kind !== 'object') return null
  return containerFormat.build(props.value, parsed.value, props.unit)
})

// Нормальность gauge: значение вне порогов low/high — акцентный цвет.
function gaugeAlert(value) {
  const p = parsed.value
  if (p.kind !== 'gauge' || p.low === null || p.high === null) return false
  return value < p.low || value > p.high
}

// Gauge-шкала под числом: трек min..max, сегмент нормы low..high и маркер
// значения (clip по краю шкалы при выходе за min/max). Только для скалярного
// gauge с числовым значением; в строках контейнеров шкалы нет.
const gaugeScale = new DashboardGaugeScale()
const scale = computed(() => {
  if (missing.value) return null
  const p = parsed.value
  if (p.kind !== 'gauge') return null
  if (typeof props.value !== 'number' || !Number.isFinite(props.value)) return null
  return {
    marker: gaugeScale.fill(props.value, p.min, p.max),
    zone: gaugeScale.normZone(p.low, p.high, p.min, p.max),
    alert: gaugeAlert(props.value)
  }
})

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
    <div v-if="container" class="dash-share__value dash-share__rows">
      <div
        v-for="(row, i) in container.rows"
        :key="i"
        class="dash-share__row"
        :class="{ 'dash-share__row--alert': row.alert }"
      >
        <span v-if="row.key" class="dash-share__row__key">{{ row.key }}:</span>
        <span
          v-if="row.lamp"
          class="dash-share__lamp"
          :class="{ 'dash-share__lamp--on': row.lamp === 'on' }"
        />
        {{ row.text }}
      </div>
      <div v-if="container.hidden" class="dash-share__row dash-share__row--more">
        {{ t('svc.dash.more', { n: container.hidden }) }}
      </div>
    </div>
    <div v-else class="dash-share__value" :class="{ 'dash-share__value--alert': display.alert }">
      <span
        v-if="display.lamp !== null"
        class="dash-share__lamp"
        :class="{ 'dash-share__lamp--on': display.lamp === 'on' }"
      />
      {{ missing ? t('svc.dash.noData') : display.text }}
    </div>
    <div
      v-if="scale"
      class="dash-share__scale"
      :class="{ 'dash-share__scale--alert': scale.alert }"
    >
      <div
        v-if="scale.zone"
        class="dash-share__scale__norm"
        :style="{ left: scale.zone.left + '%', width: scale.zone.width + '%' }"
      />
      <div
        class="dash-share__scale__marker"
        :style="{ left: scale.marker.left + '%' }"
      />
    </div>
    <div v-if="display.note" class="dash-share__note">{{ display.note }}</div>
  </div>
</template>