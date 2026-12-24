<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { DashboardTypeParser } from '../../../stores/dashboard-type-parser.js'
import { DashboardValueFormat } from '../../../stores/dashboard-value-format.js'
import { DashboardContainerFormat } from '../../../stores/dashboard-container-format.js'
import { DashboardCounterRate } from '../../../stores/dashboard-counter-rate.js'
import DashboardGauge from './DashboardGauge.vue'
import './dashboard-share-card.css'

// Карточка одного live-share: метка (label||path, решает родитель) и значение.
// Отсутствующий путь или молчащий канал — «Нет данных», не ошибка.
// Опции стандарта дашбордов: `type` (DashboardTypeParser → авто/примитивы/
// discrete/timestamp/counter/gauge), `unit` (DashboardValueFormat: bytes/ms/
// суффикс) и `weight` (визуальный акцент --major/--minor, порядок не трогает).
// Рассогласование type/данных деградирует в auto (формат по фактическому
// JSON-типу). Counter показывает среднюю скорость событий между публикациями
// render-канала («X/сек» + мелкое «последнее»); первый снимок — без скорости.
// Gauge — виджет DashboardGauge (значение с unit и видимая шкала min..max:
// заполнение до значения, сегмент нормы low..high; вне нормы — danger).
// Discrete — статус-чип-пилюля на всю ширину блока значения: метка прижата
// к левому краю, лампа (on — зелёная, off — красная) у правого — по аналогии
// с discrete-строками контейнеров; отдельного label-элемента нет (пустая
// метка — чип только с лампой). Контейнеры
// (Array/Record/объектный литерал) — список строк-таблиц по внутреннему типу
// (DashboardContainerFormat): у текстовых строк ключ растянут слева, значение
// прижато вправо; discrete-строки — ключ слева, лампа у правого края без
// текста; gauge-строка — во всю ширину compact-виджет DashboardGauge: строка
// «ключ слева — значение справа», под ней трек на всю ширину строки.
// Максимум 4 строки, остаток «… ещё N»; при несоответствии значения типу —
// деградация в auto.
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

// Скалярный gauge с числовым значением — рендерится виджетом DashboardGauge;
// нечисловое значение деградирует в auto-ветку ниже.
const scalarGauge = computed(() => {
  if (missing.value) return null
  if (parsed.value.kind !== 'gauge') return null
  return typeof props.value === 'number' && Number.isFinite(props.value) ? props.value : null
})

// Скалярный discrete — статус-чип «● метка» вместо пары label+лампа.
const scalarDiscrete = computed(() => !missing.value && parsed.value.kind === 'discrete')

// Число с unit (bytes/ms/суффикс) либо авто-формат по фактическому типу.
function displayNumber(value) {
  const withUnit = format.number(value, props.unit)
  return withUnit !== null ? withUnit : format.auto(value)
}

const display = computed(() => {
  if (missing.value) return { text: null, note: null, lamp: null }
  const kind = parsed.value.kind
  const value = props.value

  // Лампа сама по себе значение — текст не рендерим.
  if (kind === 'discrete') {
    return { text: null, note: null, lamp: value ? 'on' : 'off' }
  }

  if (kind === 'counter') {
    const state = counterState.value
    if (state && state.rate !== null) {
      return {
        text: t('svc.dash.perSec', { value: format.number(state.rate) }),
        note: t('svc.dash.lastValue', { value: displayNumber(state.last) }),
        lamp: null
      }
    }
    // Первый снимок (или скорость не вычислима) — показываем само значение.
    return { text: displayNumber(value), note: null, lamp: null }
  }

  if (kind === 'timestamp') {
    const relative = format.relativeTime(value)
    if (relative !== null) return { text: relative, note: null, lamp: null }
    return { text: format.auto(value), note: null, lamp: null }
  }

  // auto/примитивы/контейнеры и нечисловой gauge: формат по фактическому
  // JSON-типу; unit — суффикс.
  return { text: displayNumber(value), note: null, lamp: null }
})

const rootClass = computed(() => ({
  'dash-share--missing': missing.value,
  'dash-share--major': props.weight === 'major',
  'dash-share--minor': props.weight === 'minor'
}))
</script>

<template>
  <div class="dash-share card" :class="rootClass">
    <div v-if="!scalarDiscrete" class="dash-share__label">{{ label }}</div>
    <div v-if="container" class="dash-share__value dash-share__rows">
      <div
        v-for="(row, i) in container.rows"
        :key="i"
        class="dash-share__row"
        :class="{ 'dash-share__row--alert': row.alert, 'dash-share__row--gauge': !!row.gauge }"
      >
        <span v-if="row.key && !row.gauge" class="dash-share__row__key">{{ row.key }}</span>
        <DashboardGauge
          v-if="row.gauge"
          :label="row.key"
          :value="row.gauge.value"
          :descriptor="row.gauge.descriptor"
          :unit="row.gauge.unit"
          compact
        />
        <span v-else class="dash-share__row__tail">
          <span
            v-if="row.lamp"
            class="dash-share__lamp"
            :class="{ 'dash-share__lamp--on': row.lamp === 'on' }"
          />
          <template v-else>{{ row.text }}</template>
        </span>
      </div>
      <div v-if="container.hidden" class="dash-share__row dash-share__row--more">
        {{ t('svc.dash.more', { n: container.hidden }) }}
      </div>
    </div>
    <DashboardGauge
      v-else-if="scalarGauge !== null"
      :value="scalarGauge"
      :descriptor="parsed"
      :unit="unit"
    />
    <div v-else-if="scalarDiscrete" class="dash-share__value dash-share__value--chip">
      <span
        class="dash-share__chip"
        :class="display.lamp === 'on' ? 'dash-share__chip--on' : 'dash-share__chip--off'"
      >
        <span v-if="label" class="dash-share__chip__text">{{ label }}</span>
        <span
          class="dash-share__lamp"
          :class="{ 'dash-share__lamp--on': display.lamp === 'on' }"
        />
      </span>
    </div>
    <div v-else class="dash-share__value">
      <span
        v-if="display.lamp !== null"
        class="dash-share__lamp"
        :class="{ 'dash-share__lamp--on': display.lamp === 'on' }"
      />
      <template v-else>{{ missing ? t('svc.dash.noData') : display.text }}</template>
    </div>
    <div v-if="display.note" class="dash-share__note">{{ display.note }}</div>
  </div>
</template>