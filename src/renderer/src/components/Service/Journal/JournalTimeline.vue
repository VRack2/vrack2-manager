<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { EVENT_TYPES, TYPE_META } from '../../../journal/journal-palette.js'
import { dayLabel, hmLabel } from '../../../utils/format-time.js'
import { bucketByType, bucketTotal, byTypeKeys, globalTotals } from '../../../journal/journal-aggregate.js'
import './journal-timeline.css'

const MIN_SLOT = 24

const props = defineProps({
  stats: { type: Object, required: true },
  types: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:types', 'brush', 'zoom-reset'])

const { t } = useI18n()

const buckets = computed(() => props.stats.buckets)

// Производные бакета: общее число записей и разбивка по типам.
const derived = computed(() =>
  props.stats.buckets.map((b) => ({ t: b.t, e: b.e, total: bucketTotal(b), byType: bucketByType(b) }))
)
const maxCount = computed(() => Math.max(1, ...derived.value.map((b) => b.total)))

/*
 * Замер размеров контейнера и области столбцов для пропорциональной геометрии.
 */
const scrollRef = ref(null)
const barsRef = ref(null)
const plotW = ref(0)
const plotH = ref(0)
let ro = null
/*
 * Обновления ResizeObserver коалесцируются через rAF и пишутся только при
 * реальном изменении: синхронная запись внутри RO-колбэка (перерисовка колонок
 * может вызвать горизонтальный скроллбар) запускает следующий раунд RO в том же
 * цикле, и Chromium прерывает его ошибкой «loop completed with undelivered
 * notifications». Отложенная запись разрывает цепочку.
 */
let pendingW = null
let pendingH = null
let sizeRaf = 0
const flushSize = () => {
  sizeRaf = 0
  if (pendingW !== null && pendingW !== plotW.value) plotW.value = pendingW
  if (pendingH !== null && pendingH !== plotH.value) plotH.value = pendingH
  pendingW = null
  pendingH = null
}
onMounted(() => {
  if (typeof ResizeObserver !== 'function') return
  const s = scrollRef.value
  const b = barsRef.value
  if (s) plotW.value = s.clientWidth
  if (b) plotH.value = b.clientHeight
  ro = new ResizeObserver((entries) => {
    for (const e of entries) {
      if (e.target === s) pendingW = e.contentRect.width
      if (e.target === b) pendingH = e.contentRect.height
    }
    if (!sizeRaf) sizeRaf = requestAnimationFrame(flushSize)
  })
  if (s) ro.observe(s)
  if (b) ro.observe(b)
})
onBeforeUnmount(() => {
  if (sizeRaf) cancelAnimationFrame(sizeRaf)
  if (ro) ro.disconnect()
  ro = null
})

/*
 * Геометрия графика пропорциональна времени: домен [первый бакет, последний
 * бакет] растянут на ширину контейнера, позиция и ширина каждого бакета
 * вычисляются из его границ. Крайние бакеты (после обрезки адаптером) уже
 * обычных — они занимают пропорционально меньше места. Горизонтальный скролл
 * включается, только когда бакетов не хватает ширине (уже MIN_SLOT на бакет).
 */
const domain = computed(() => {
  const b = buckets.value
  if (!b.length) return null
  return { t0: b[0].t, t1: b[b.length - 1].e, span: Math.max(1, b[b.length - 1].e - b[0].t) }
})
const contentW = computed(() => Math.max(plotW.value, buckets.value.length * MIN_SLOT))
const xOf = (time) => {
  const d = domain.value
  if (!d) return 0
  return ((time - d.t0) / d.span) * contentW.value
}
const slotW = (b) => Math.max(2, xOf(b.e) - xOf(b.t))
const barW = (b) => Math.min(64, Math.max(12, slotW(b) * 0.45))

const dateTime = (ms) => `${dayLabel(ms)} ${hmLabel(ms)}`
const isSubDay = computed(() => /h|m|s/.test(props.stats.interval) && !/d|w/.test(props.stats.interval))
const tickLabel = (ms) => (isSubDay.value ? dateTime(ms) : dayLabel(ms))
const periodLabel = computed(() => {
  const b = props.stats.buckets
  if (!b || !b.length) return ''
  const start = b[0].t
  const last = b[b.length - 1]
  if (isSubDay.value) return `${dateTime(start)} — ${dateTime(last.e)}`
  return `${dayLabel(start)} — ${dayLabel(last.t)}`
})

// Сегменты стека бакета снизу вверх в каноническом порядке типов.
const segs = (b) => {
  const out = []
  let acc = 0
  for (const type of EVENT_TYPES) {
    const v = b.byType[type] ?? 0
    if (v <= 0) continue
    const h = (v / maxCount.value) * plotH.value
    out.push({ type, value: v, h, bottom: acc })
    acc += h
  }
  return out
}
const barH = (b) => (b.total / maxCount.value) * plotH.value

const toggleType = (type) => {
  const cur = props.types
  const next = cur.includes(type) ? cur.filter((x) => x !== type) : [...cur, type]
  emit('update:types', next)
}
const clearFocus = () => emit('update:types', [])
const typeActive = (type) => props.types.length === 0 || props.types.includes(type)
const typeOpacity = (type) => (typeActive(type) ? 1 : 0.16)

const totals = computed(() => globalTotals(props.stats))
const presentTypes = computed(() => EVENT_TYPES.filter((type) => (totals.value[type] ?? 0) > 0))

const hover = ref(null)
const hoveredBucket = computed(() => {
  if (hover.value === null) return null
  const b = derived.value[hover.value]
  // Пустые бакеты показывать в тултипе нечего.
  if (!b || b.total === 0) return null
  return b
})
const hoveredRaw = computed(() => (hover.value === null ? null : buckets.value[hover.value] ?? null))
const hoveredSegs = computed(() => (hoveredBucket.value ? segs(hoveredBucket.value) : []))
/* Тултип с position: fixed: парит над столбцом и не обрезается областью графика. */
const tipPos = ref({ x: 0, y: 0 })
const onColEnter = (i, ev) => {
  if (dragging.value) return
  hover.value = i
  const rect = ev.currentTarget.getBoundingClientRect()
  tipPos.value = { x: rect.left + rect.width / 2, y: rect.bottom - barH(derived.value[i]) }
}
const onColLeave = () => {
  hover.value = null
}

const senderTypes = (byType) => byTypeKeys(byType)

/*
 * Brush: перетаскивание мышью по области столбцов рисует рамку диапазона,
 * отпускание emits `brush` с непрерывными границами [t0, t1] (не привязка к
 * бакетам — время линейно вдоль ширины графика). Двойной клик — `zoom-reset`.
 */
const MIN_DRAG = 4
const dragging = ref(false)
const sel = ref(null) // { a, b } в пикселях области столбцов
const timeAt = (x) => {
  const d = domain.value
  if (!d || contentW.value <= 0) return null
  return d.t0 + (x / contentW.value) * d.span
}
const localX = (ev) => {
  const rect = barsRef.value.getBoundingClientRect()
  return Math.max(0, Math.min(contentW.value, ev.clientX - rect.left))
}
let onWinMove = null
let onWinUp = null
const detachBrush = () => {
  if (onWinMove) window.removeEventListener('mousemove', onWinMove)
  if (onWinUp) window.removeEventListener('mouseup', onWinUp)
  onWinMove = null
  onWinUp = null
}
const onBrushDown = (ev) => {
  if (ev.button !== 0 || !derived.value.length) return
  const x0 = localX(ev)
  dragging.value = true
  hover.value = null
  sel.value = { a: x0, b: x0 }
  onWinMove = (e) => {
    sel.value = { a: x0, b: localX(e) }
  }
  onWinUp = (e) => {
    detachBrush()
    const x1 = localX(e)
    sel.value = null
    dragging.value = false
    if (Math.abs(x1 - x0) < MIN_DRAG) return
    const t0 = timeAt(Math.min(x0, x1))
    const t1 = timeAt(Math.max(x0, x1))
    if (t0 !== null && t1 !== null) emit('brush', t0, t1)
  }
  window.addEventListener('mousemove', onWinMove)
  window.addEventListener('mouseup', onWinUp)
}
onBeforeUnmount(detachBrush)
</script>

<template>
  <section class="tl-widget card">
    <header class="tl-header">
      <span class="tl-title-name">{{ t('svc.jrn.buckets', { interval: stats.interval }) }}</span>
      <span class="tl-hint">{{ t('svc.jrn.brushHint') }}</span>
      <span class="tl-period">{{ periodLabel }}</span>
    </header>

    <div class="tl-legend">
      <button v-if="types.length" type="button" class="tl-legend-clear" @click="clearFocus">
        {{ t('svc.jrn.clear') }}
      </button>
      <button
        v-for="type in presentTypes"
        :key="type"
        type="button"
        class="tl-legend-chip"
        :class="{ dim: !typeActive(type) }"
        @click="toggleType(type)"
      >
        <span class="tl-legend-dot" :style="{ background: TYPE_META[type].color }"></span>
        <span class="tl-legend-label">{{ TYPE_META[type].label }}</span>
        <span class="tl-legend-count">{{ totals[type] || 0 }}</span>
      </button>
    </div>

    <div ref="scrollRef" class="tl-plot-scroll">
      <div class="tl-plot">
        <div class="tl-axis">
          <div
            v-for="(b, i) in buckets"
            :key="'ax-' + i"
            class="tl-axis-tick"
            :style="{ left: xOf(b.t) + 'px', width: slotW(b) + 'px' }"
          >
            <span class="tl-axis-line"></span>
            <span class="tl-axis-label">{{ tickLabel(b.t) }}</span>
          </div>
        </div>

        <div
          ref="barsRef"
          class="tl-bars"
          :class="{ brushing: dragging }"
          @mousedown="onBrushDown"
          @dblclick="emit('zoom-reset')"
        >
          <div
            v-for="(b, i) in derived"
            :key="'bar-' + i"
            class="tl-col"
            :class="{ hot: hover === i }"
            :style="{ left: xOf(b.t) + 'px', width: slotW(b) + 'px' }"
            @mouseenter="onColEnter(i, $event)"
            @mouseleave="onColLeave"
          >
            <div class="tl-bar" :style="{ height: barH(b) + 'px', width: barW(b) + 'px' }">
              <div
                v-for="seg in segs(b)"
                :key="seg.type"
                class="tl-seg"
                :style="{
                  height: seg.h + 'px',
                  bottom: seg.bottom + 'px',
                  background: TYPE_META[seg.type].color,
                  opacity: typeOpacity(seg.type)
                }"
              ></div>
            </div>
          </div>

          <div
            v-if="sel"
            class="tl-brush"
            :style="{
              left: Math.min(sel.a, sel.b) + 'px',
              width: Math.abs(sel.b - sel.a) + 'px'
            }"
          ></div>
        </div>
      </div>
    </div>

    <div
      v-if="hoveredBucket"
      class="tl-tip"
      :style="{
        left: tipPos.x + 'px',
        top: tipPos.y + 'px',
        transform: 'translate(-50%, calc(-100% - 10px))'
      }"
    >
      <div class="tl-tip-date">{{ tickLabel(hoveredBucket.t) }}</div>
      <div class="tl-tip-total">
        <span class="tl-tip-num">{{ hoveredBucket.total }}</span>
        <span class="tl-meta-k">{{ t('svc.jrn.records') }}</span>
      </div>
      <div v-for="seg in hoveredSegs" :key="'tip-' + seg.type" class="tl-tip-row">
        <span class="tl-tip-dot" :style="{ background: TYPE_META[seg.type].color }"></span>
        <span class="tl-tip-name">{{ TYPE_META[seg.type].label }}</span>
        <span class="tl-tip-val">{{ seg.value }}</span>
      </div>
      <div v-if="hoveredRaw && hoveredRaw.senders.length" class="tl-tip-devices">
        <div class="tl-tip-devices-label">{{ t('svc.jrn.senders') }}</div>
        <div v-for="s in hoveredRaw.senders" :key="'tipdev-' + s.device" class="tl-tip-device">
          <span class="tl-tip-device-name">{{ s.device }}</span>
          <span class="tl-tip-device-vals">
            <span v-for="type in senderTypes(s.byType)" :key="'tipdv-' + type" class="tl-tip-device-count">
              <span class="tl-tip-dot" :style="{ background: TYPE_META[type].color }"></span>
              {{ s.byType[type] }}
            </span>
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
