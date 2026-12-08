<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { typeMeta } from '../../../journal/journal-palette.js'
import { EntryEvent } from '../../../journal/entry-event.js'
import EventItem from '../../Events/EventItem.vue'
import { fmtClock, fmtDate } from '../../../utils/format-time.js'
import './journal-table.css'

// Список записей журнала: каждая строка — общий виджет EventItem (тот же, что
// в ленте устройства, консоли и AI-уликах): путь-заголовок с типом канала,
// цветная полоска из палитры типов, время и ×n справа, дерево JsonValueNode
// по клику. Раскрытие — одно на строку, кнопки «развернуть/свернуть все»
// перещёлкивают все строки.
const props = defineProps({
  log: { type: Object, required: true },
  sid: { type: String, required: true },
  // Выбранные типы (пусто = все): легенда таймлайна фильтрует журнал.
  types: { type: Array, default: () => [] }
})

const { t } = useI18n()

// Свежие записи сверху — порядок чтения журнала.
const entries = computed(() => {
  let rows = props.log.entries.rows
  if (props.types.length) rows = rows.filter((e) => props.types.includes(e.type))
  return [...rows].reverse()
})

// Ключ строки: два разных события могут совпасть по t/device/type/port,
// поэтому добавляем индекс — без дублей v-for.
const rowKey = (e, i) => `${i}|${e.t}|${e.l}|${e.device}|${e.type}|${e.port ?? ''}`

const rows = computed(() =>
  entries.value.map((e, i) => ({
    key: rowKey(e, i),
    event: EntryEvent.event(e),
    device: String(e.device ?? ''),
    tone: typeMeta(e.type).color,
    metaText: EntryEvent.metaText(e),
    metaTitle: EntryEvent.metaTitle(e)
  }))
)

// Раскрытие всех строк: булевы «импульсы» — виджет реагирует на включение.
const expandAll = ref(false)
const collapseAll = ref(false)
function allOpen() {
  collapseAll.value = false
  expandAll.value = true
}
function allClosed() {
  expandAll.value = false
  collapseAll.value = true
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
    <ul v-else class="jrn-list">
      <EventItem
        v-for="row in rows"
        :key="row.key"
        :event="row.event"
        :service="sid"
        :device="row.device"
        :tone="row.tone"
        :meta-text="row.metaText"
        :meta-title="row.metaTitle"
        :expand-all="expandAll"
        :collapse-all="collapseAll"
      />
    </ul>
  </section>
</template>
