<script setup>
import { computed } from 'vue'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import EventItem from '../../Events/EventItem.vue'
import './ai-verify-evidence-logs.css'

// События канал-лога из бандла улик: свежайшие сверху. Строка — тот же общий
// виджет, что лента «События & Данные» устройства и журнал (EventItem): путь
// services.<sid>.devices.<did>.<type>, сообщение и кликом раскрываемое
// JsonValueNode-дерево всего события. Сжатые повторы показывают диапазон и ×n
// вместо #id (metaText), точное время — в title.
const props = defineProps({
  logs: { type: Array, required: true },
  sid: { type: String, required: true }
})

const rows = computed(() =>
  [...props.logs]
    .map((l, i) => ({ l, i }))
    .reverse()
    .map(({ l, i }) => ({
      key: `${l.t}|${l.device}|${l.type}|${i}`,
      device: String(l.device ?? ''),
      event: {
        id: null,
        target: String(l.type ?? 'log'),
        message: typeof l.value === 'string' ? l.value : (l.value && l.value.message) || '',
        trace: l,
        timestamp: Number(l.t) || 0
      },
      metaText: rangeLabel(l),
      metaTitle: exact(l)
    }))
)

function rangeLabel(l) {
  const n = Number(l.n) || 1
  const first = fmtClock(Number(l.t) || 0)
  if (n <= 1) return first
  const last = fmtClock(Number(l.l) || Number(l.t) || 0)
  return `${first}–${last} ×${n}`
}

function exact(l) {
  return `${fmtDate(Number(l.t) || 0)} ${fmtClock(Number(l.t) || 0)}`
}
</script>

<template>
  <ul class="ai-evl">
    <EventItem
      v-for="row in rows"
      :key="row.key"
      :event="row.event"
      :service="sid"
      :device="row.device"
      :meta-text="row.metaText"
      :meta-title="row.metaTitle"
    />
  </ul>
</template>
