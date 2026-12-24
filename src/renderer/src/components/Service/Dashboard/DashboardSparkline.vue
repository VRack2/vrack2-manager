<script setup>
import { computed } from 'vue'

// Тонкая линия истории метрики для компактных карточек дашборда: инлайн-SVG
// polyline без осей, сетки и тултипов. Цвет дорожки линии — токен темы через
// класс тона ('ok'|'accent'). Null-значения пропускаются: линия разрывается.
// Менее двух точек — пустая дорожка, компонент не падает.
// scale (gauge-шкала: { zone, alert }) — фон-трек с сегментом нормы под линией;
// линия рисуется поверх, оси/деления не рисуются.
const props = defineProps({
  values: { type: Array, default: () => [] },
  tone: { type: String, default: 'ok' },
  scale: { type: Object, default: null }
})

const W = 100
const H = 24
const PAD = 2

// Координаты точек в системе viewBox; stroke остаётся тонким (2px) через
// vector-effect="non-scaling-stroke" при растяжении на всю ширину карточки.
const polyline = computed(() => {
  const vals = (props.values || []).map((v) =>
    typeof v === 'number' && Number.isFinite(v) ? v : null
  )
  const nums = vals.filter((v) => v !== null)
  if (nums.length < 2) return null
  let min = nums[0]
  let max = nums[0]
  for (const v of nums) {
    if (v < min) min = v
    if (v > max) max = v
  }
  const span = max - min
  const step = W / (vals.length - 1)
  const pts = []
  vals.forEach((v, i) => {
    if (v === null) return
    const ratio = span === 0 ? 0.5 : (max - v) / span
    pts.push((i * step).toFixed(2) + ',' + (PAD + (H - 2 * PAD) * ratio).toFixed(2))
  })
  return pts.length >= 2 ? pts.join(' ') : null
})
</script>

<template>
  <div class="dash-spark" :class="'dash-spark--' + tone">
    <div
      v-if="scale && scale.zone"
      class="dash-spark__norm"
      :class="{ 'dash-spark__norm--alert': scale.alert }"
      :style="{ left: scale.zone.left + '%', width: scale.zone.width + '%' }"
    />
    <svg
      v-if="polyline"
      class="dash-spark__svg"
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        :points="polyline"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        vector-effect="non-scaling-stroke"
      />
    </svg>
  </div>
</template>