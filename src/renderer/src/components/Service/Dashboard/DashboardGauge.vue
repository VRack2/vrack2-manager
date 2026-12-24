<script setup>
import { computed } from 'vue'
import { DashboardGaugeScale } from '../../../stores/dashboard-gauge-scale.js'
import { DashboardValueFormat } from '../../../stores/dashboard-value-format.js'
import './dashboard-gauge.css'

// Gauge-виджет стандарта дашбордов — единственный рендер типа gauge<...>
// везде. Скалярный (compact=false): значение с unit (DashboardValueFormat)
// и видимая шкала min..max (DashboardGaugeScale). Compact-вариант (строки
// контейнеров) занимает всю строку: первая строка — label (ключ, слева,
// truncate) и значение справа, под ней трек на всю ширину строки. Начинка
// одна: заполнение от min до значения (--ok в норме, --danger вне порогов
// low/high или за краями шкалы — fill прижат к краю), сегмент нормы
// low..high подсвечен поверх трека. Красные вертикальные риски (--danger,
// 2px) на позициях реально заданных порогов lowSet/highSet — граница нормы,
// за которую значение не должно вылезать; пустой слот (порог на краю шкалы)
// риска не получает.
const props = defineProps({
  value: { type: Number, required: true },
  descriptor: { type: Object, required: true },
  unit: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  label: { type: String, default: '' }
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
  const ticks = []
  if (d.lowSet === true) {
    const left = gaugeScale.threshold(d.low, d.min, d.max)
    if (left !== null) ticks.push(left)
  }
  if (d.highSet === true) {
    const left = gaugeScale.threshold(d.high, d.min, d.max)
    if (left !== null) ticks.push(left)
  }
  return {
    fill,
    zone: gaugeScale.normZone(d.low, d.high, d.min, d.max),
    alert: fill.out || outThresholds,
    ticks
  }
})
</script>

<template>
  <div class="dash-gauge" :class="{ 'dash-gauge--compact': compact }">
    <div v-if="compact" class="dash-gauge__line">
      <span v-if="label" class="dash-gauge__key">{{ label }}</span>
      <span class="dash-gauge__value" :class="{ 'dash-gauge__value--alert': scale.alert }">
        {{ text }}
      </span>
    </div>
    <div v-else class="dash-gauge__value" :class="{ 'dash-gauge__value--alert': scale.alert }">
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
      <div
        v-for="(tick, i) in scale.ticks"
        :key="i"
        class="dash-gauge__tick"
        :style="{ left: tick + '%' }"
      />
    </div>
  </div>
</template>