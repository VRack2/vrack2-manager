<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { typeMeta } from '../../../journal/journal-palette.js'
import { entryKey } from '../../../journal/journal-adapter.js'
import { fmtClock, fmtDate } from '../../../utils/format-time.js'
import { JsonHighlighter } from '../../../utils/json-highlight.js'
import './journal-table.css'

const props = defineProps({
  log: { type: Object, required: true },
  // Выбранные типы (пусто = все): легенда таймлайна фильтрует журнал.
  types: { type: Array, default: () => [] }
})

const { t } = useI18n()

const highlighter = new JsonHighlighter()

// Свежие записи сверху — порядок чтения журнала.
const entries = computed(() => {
  let rows = props.log.entries.rows
  if (props.types.length) rows = rows.filter((e) => props.types.includes(e.type))
  return [...rows].reverse()
})

// Префикс индексом: два разных события могут совпасть по t/device/type/port,
// и дубликаты ключей v-for оставляют лишние узлы DOM после перестановки.
const keyOf = (e, i) => `${i}:${entryKey(e)}`

// Устойчивая идентичность для состояния раскрытия — без индекса.
const idOf = (e) => entryKey(e)

const expanded = ref(new Set())
const isExpanded = (e) => expanded.value.has(idOf(e))
const toggle = (e) => {
  const k = idOf(e)
  const next = new Set(expanded.value)
  if (next.has(k)) next.delete(k)
  else next.add(k)
  expanded.value = next
}
const allOpen = () => {
  expanded.value = new Set(entries.value.map(idOf))
}
const allClosed = () => {
  expanded.value = new Set()
}

const first = computed(() => entries.value[entries.value.length - 1])
const last = computed(() => entries.value[0])
const periodLabel = computed(() => {
  if (!first.value || !last.value) return '—'
  // Один день — показываем диапазон времени вместо повторяющейся даты.
  if (fmtDate(first.value.t) === fmtDate(last.value.l))
    return `${fmtDate(first.value.t)} ${fmtClock(first.value.t)} — ${fmtClock(last.value.l)}`
  return `${fmtDate(first.value.t)} — ${fmtDate(last.value.l)}`
})
</script>

<template>
  <section class="jrn-widget card">
    <header class="jrn-header">
      <span class="jrn-count">{{ t('svc.jrn.latest', { shown: entries.length, total: log.total }) }}</span>
      <span v-if="periodLabel" class="jrn-period">{{ periodLabel }}</span>
      <div class="jrn-head-actions">
        <button class="jrn-mini-btn" type="button" @click="allOpen">{{ t('svc.jrn.openAll') }}</button>
        <button class="jrn-mini-btn" type="button" @click="allClosed">{{ t('svc.jrn.closeAll') }}</button>
      </div>
    </header>

    <div v-if="!entries.length" class="jrn-empty">{{ t('svc.jrn.noTypeRows') }}</div>
    <ol v-else class="jrn-list">
      <li v-for="(e, i) in entries" :key="keyOf(e, i)" class="jrn-item">
        <div class="jrn-row" @click="toggle(e)">
          <span class="jrn-dot" :style="{ background: typeMeta(e.type).color }" :title="typeMeta(e.type).label"></span>
          <span class="jrn-time">{{ fmtClock(e.t) }}</span>
          <span class="jrn-device">{{ e.device }}</span>
          <span v-if="e.port" class="jrn-port">{{ e.port }}</span>
          <button
            class="jrn-toggle"
            type="button"
            :class="{ open: isExpanded(e) }"
            :aria-expanded="isExpanded(e)"
            :aria-label="isExpanded(e) ? t('svc.jrn.hideDetails') : t('svc.jrn.showDetails')"
            @click.stop="toggle(e)"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M6 4l4 4-4 4"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>

        <div v-if="isExpanded(e)" class="jrn-detail">
          <div class="jrn-detail-head">
            <span class="jrn-detail-type" :style="{ color: typeMeta(e.type).color }">{{
              typeMeta(e.type).label
            }}</span>
            <span class="jrn-detail-meta"
              >{{ fmtDate(e.t) }} {{ fmtClock(e.t) }} · {{ e.device }} → {{ e.port || '—' }}</span
            >
            <span v-if="e.n > 1" class="jrn-detail-count">×{{ e.n }}</span>
          </div>
          <pre class="jrn-json" v-html="highlighter.html(e.value)"></pre>
        </div>
      </li>
    </ol>
  </section>
</template>
