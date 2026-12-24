<script setup>
import { computed } from 'vue'
import { DashboardGaugeScale } from '../../../stores/dashboard-gauge-scale.js'
import { DashboardValueFormat } from '../../../stores/dashboard-value-format.js'
import './dashboard-gauge.css'

// Gauge-виджет стандарта дашбордов — единственный рендер типа gauge<...>
// везде: скалярная share-карточка, элементы Array<T> и значения
// Record<string,T> (в строках контейнеров — compact-вариант). Значение с
// unit (DashboardValueFormat) и видимая шкала min..max (DashboardGaugeScale):
// заполнение от min до значения (--ok в норме, --danger вне порогов low/high
// или за краями шкалы — fill прижат к краю), сегмент нормы low..high
// подсвечен поверх трека.
const props = defineProps({
  value: { type: Number, required: true },
  descriptor: { type: Object, required: true },
  unit: { type: String, default: '' },
  compact: { type: Boolean, default: false }
})

const format = new DashboardValueFormat()
const gaugeScale = new DashboardGaugeScale()

const text = computed(() => {
  const withUnit = format.number(props.value, props.unit)
  return withUnit !== null ? withUnit : format.auto(props.value)
})

const scale = computed(() => {
  const d = props.descriptor || {}
  const fill = gaugeScale.fill(props.value, d.min, d.max)
  const outThresholds =
    d.low !== null && d.high !== null && (props.value < d.low || props.value > d.high)
  return {
    fill,
    zone: gaugeScale.normZone(d.low, d.high, d.min, d.max),
    alert: fill.out || outThresholds
  }
})
</script>

<template>
  <div class="dash-gauge" :class="{ 'dash-gauge--compact': compact }">
    <div class="dash-gauge__value" :class="{ 'dash-gauge__value--alert': scale.alert }">
      {{ text }}
    </div>
    <div class="dash-gauge__track">
      <div
        v-if="scale.zone"
        class="dash-gauge__zone"
        :style="{ left: scale.zone.left + '%', width: scale.zone.width + '%' }"
      />
      <div
        class="dash-gauge__fill"
        :class="{ 'dash-gauge__fill--alert': scale.alert }"
        :style="{ width: scale.fill.right + '%' }"
      />
    </div>
  </div>
</template>