<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { hmLabel, hmsLabel } from '../../utils/format-time.js'
import './metrics-line-chart.css'

// Переиспользуемый линейный график на canvas.
// series: [{ key, label, color, get: (point) => number }]
// data:   [{ t, ... }] — точки отсортированы по времени.
const props = defineProps({
  title: { type: String, default: '' },
  series: { type: Array, required: true },
  data: { type: Array, required: true },
  yFormat: { type: Function, required: true },
  periodMs: { type: Number, required: true },
  endAt: { type: Number, default: null },
  size: { type: String, default: 'middle' },
  vAlign: { type: Number, default: 1 }
})

const canvasRef = ref(null)
const tooltipRef = ref(null)
let resizeObserver = null
let hoverTime = null

const tooltip = ref({ visible: false, x: 0, y: 0, flip: false, time: '', values: [] })

function niceMax(v) {
  if (v <= 0) return 1
  const exp = Math.floor(Math.log10(v))
  const base = Math.pow(10, exp)
  const n = v / base
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10
  return nice * base
}

function formatTime(t) {
  return hmLabel(t)
}

function formatTimeFull(t) {
  return hmsLabel(t)
}

function draw() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  const rect = canvas.getBoundingClientRect()
  const W = Math.max(1, Math.round(rect.width))
  const H = Math.max(1, Math.round(rect.height))
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr
    canvas.height = H * dpr
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)

  const cs = getComputedStyle(canvas)
  const border = cs.getPropertyValue('--border').trim() || '#2a2f3a'
  const textFaint = cs.getPropertyValue('--text-faint').trim() || '#6b7280'

  const pad = { top: 14, right: 16, bottom: 26, left: 58 }
  const plotW = W - pad.left - pad.right
  const plotH = H - pad.top - pad.bottom
  if (plotW <= 10 || plotH <= 10) return

  const t1 = props.endAt || Date.now()
  const t0 = t1 - props.periodMs

  // Диапазон Y зависит от режима масштабирования.
  let minY = Infinity
  let maxY = -Infinity
  for (const s of props.series) {
    for (const p of props.data) {
      if (p.t < t0) continue
      const v = s.get(p)
      if (v === null || v === undefined) continue
      if (v < minY) minY = v
      if (v > maxY) maxY = v
    }
  }

  let yMin
  let yMax
  if (props.vAlign === 2) {
    // «Мин–макс»: шкала по фактическому диапазону данных с небольшим отступом.
    if (!isFinite(minY) || !isFinite(maxY) || minY === maxY) {
      const base = isFinite(maxY) ? maxY : 1
      const pad = Math.abs(base) * 0.1 || 1
      yMin = base - pad
      yMax = base + pad
    } else {
      const range = maxY - minY
      yMin = minY - range * 0.08
      yMax = maxY + range * 0.08
    }
    // Не уходим ниже нуля, если все значения неотрицательные.
    if (isFinite(minY) && minY >= 0) yMin = 0
  } else {
    // «От нуля»: ось всегда начинается с 0.
    yMin = 0
    yMax = niceMax(maxY || 1)
  }
  if (yMax <= yMin) yMax = yMin + 1

  const x = (t) => pad.left + ((t - t0) / (t1 - t0)) * plotW
  const y = (v) => pad.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH

  ctx.font = '11px -apple-system, system-ui, sans-serif'

  // Горизонтальная сетка + подписи Y.
  const ySteps = 5
  for (let i = 0; i <= ySteps; i++) {
    const v = yMin + ((yMax - yMin) / ySteps) * i
    const yy = y(v)
    ctx.strokeStyle = border
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(pad.left, yy)
    ctx.lineTo(pad.left + plotW, yy)
    ctx.stroke()
    ctx.fillStyle = textFaint
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(props.yFormat(v), pad.left - 8, yy)
  }

  // Вертикальная сетка + подписи времени.
  const xSteps = 6
  for (let i = 0; i <= xSteps; i++) {
    const t = t0 + ((t1 - t0) / xSteps) * i
    const xx = x(t)
    ctx.strokeStyle = border
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(xx, pad.top)
    ctx.lineTo(xx, pad.top + plotH)
    ctx.stroke()
    ctx.fillStyle = textFaint
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(formatTime(t), xx, pad.top + plotH + 8)
  }

  // Линии метрик.
  for (const s of props.series) {
    ctx.strokeStyle = s.color
    ctx.lineWidth = 1.6
    ctx.lineJoin = 'round'
    ctx.beginPath()
    let started = false
    for (const p of props.data) {
      if (p.t < t0) continue
      const v = s.get(p)
      if (v === null || v === undefined) continue
      const px = x(p.t)
      const py = y(v)
      if (!started) {
        ctx.moveTo(px, py)
        started = true
      } else {
        ctx.lineTo(px, py)
      }
    }
    ctx.stroke()
  }

  // Вертикальная линия курсора + точки.
  if (hoverTime !== null && hoverTime >= t0 && hoverTime <= t1) {
    const hx = x(hoverTime)
    ctx.strokeStyle = textFaint
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(hx, pad.top)
    ctx.lineTo(hx, pad.top + plotH)
    ctx.stroke()
    ctx.setLineDash([])

    const point = findNearestPoint(hoverTime)
    if (point) {
      for (const s of props.series) {
        const v = s.get(point)
        if (v === null || v === undefined) continue
        const px = x(point.t)
        const py = y(v)
        ctx.fillStyle = s.color
        ctx.beginPath()
        ctx.arc(px, py, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }
}

function findNearestPoint(time) {
  const data = props.data
  if (!data.length) return null
  let best = null
  let bestDist = Infinity
  for (const p of data) {
    const d = Math.abs(p.t - time)
    if (d < bestDist) {
      bestDist = d
      best = p
    }
  }
  return best
}

async function onCanvasMouseMove(e) {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  const mouseX = e.clientX - rect.left
  const mouseY = e.clientY - rect.top

  const W = rect.width
  const pad = { top: 14, right: 16, bottom: 26, left: 58 }
  const plotW = W - pad.left - pad.right
  if (plotW <= 0) return

  const t1 = props.endAt || Date.now()
  const t0 = t1 - props.periodMs
  const ratio = (mouseX - pad.left) / plotW
  const time = t0 + ratio * (t1 - t0)

  if (time < t0 || time > t1 || mouseX < pad.left || mouseX > pad.left + plotW) {
    hideTooltip()
    return
  }

  hoverTime = time
  draw()

  const point = findNearestPoint(time)
  if (!point) {
    hideTooltip()
    return
  }

  tooltip.value = {
    visible: true,
    x: mouseX,
    y: mouseY,
    flip: false,
    time: formatTimeFull(point.t),
    values: props.series.map((s) => ({
      label: s.label,
      value: s.get(point) === null || s.get(point) === undefined ? '—' : props.yFormat(s.get(point)),
      color: s.color
    }))
  }

  await nextTick()
  const tt = tooltipRef.value
  if (tt && mouseX + 12 + tt.offsetWidth > W) {
    tooltip.value.flip = true
  }
}

function onCanvasMouseLeave() {
  hideTooltip()
}

function hideTooltip() {
  if (hoverTime !== null) {
    hoverTime = null
    draw()
  }
  tooltip.value.visible = false
}

onMounted(() => {
  draw()
  resizeObserver = new ResizeObserver(() => draw())
  if (canvasRef.value) resizeObserver.observe(canvasRef.value)
})

onBeforeUnmount(() => {
  if (resizeObserver) resizeObserver.disconnect()
})

// Кормушка отдаёт новый массив data при каждой загрузке — следим за ссылкой
// (length не реагирует на замену содержимого при прежнем числе точек),
// и за набором series (добавление/снятие метрики на странице метрик).
watch(() => props.data, draw)
watch(() => props.series, draw)
watch(() => props.periodMs, draw)
watch(() => props.endAt, draw)
watch(() => props.vAlign, draw)
watch(() => props.size, draw)
</script>

<template>
  <div class="metric-chart card">
    <div class="metric-chart__head">
      <span class="metric-chart__title">{{ title }}</span>
      <div class="metric-chart__legend">
        <span v-for="s in series" :key="s.key" class="metric-chart__legend-item">
          <i class="metric-chart__legend-dot" :style="{ background: s.color }"></i>
          <span>{{ s.label }}</span>
        </span>
      </div>
    </div>
    <div class="metric-chart__body">
      <canvas
        ref="canvasRef"
        class="metric-chart__canvas"
        :class="'metric-chart__canvas--' + size"
        @mousemove="onCanvasMouseMove"
        @mouseleave="onCanvasMouseLeave"
      ></canvas>
      <div
        v-if="tooltip.visible"
        ref="tooltipRef"
        class="metric-chart__tooltip"
        :class="{ 'metric-chart__tooltip--left': tooltip.flip }"
        :style="{ left: tooltip.x + 'px', top: tooltip.y + 'px' }"
      >
        <div class="metric-chart__tooltip-time">{{ tooltip.time }}</div>
        <div v-for="v in tooltip.values" :key="v.label" class="metric-chart__tooltip-row">
          <i class="metric-chart__tooltip-dot" :style="{ background: v.color }"></i>
          <span class="metric-chart__tooltip-label">{{ v.label }}</span>
          <span class="metric-chart__tooltip-val">{{ v.value }}</span>
        </div>
      </div>
    </div>
  </div>
</template>