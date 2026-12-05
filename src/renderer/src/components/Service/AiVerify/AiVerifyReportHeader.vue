<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { formatDuration } from '../../../utils/format-duration.js'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import './ai-verify-report-header.css'

// Шапка отчёта: сводный вердикт, полоса распределения, мета и предупреждения.
// Показана над вкладками на всех табаках — постоянный контекст отчёта.
const props = defineProps({
  report: { type: Object, required: true },
  counts: { type: Object, required: true },
  warnings: { type: Array, default: () => [] }
})

const { t } = useI18n()

const ts = computed(() => Number(props.report.ts) || 0)
const createdAgo = computed(() => t('svc.ai.ago', { time: formatDuration(Date.now() - ts.value) }))
const createdExact = computed(() => `${fmtDate(ts.value)} ${fmtClock(ts.value)}`)

const total = computed(
  () => props.counts.ok + props.counts.fail + props.counts.inc + props.counts.nod + props.counts.sk
)
const status = computed(() => {
  const c = props.counts
  if (!total.value) return 'empty'
  if (c.fail > 0) return 'fail'
  if (c.inc + c.nod + c.sk > 0) return 'attention'
  return 'ok'
})
const statusIcon = computed(() => {
  if (status.value === 'ok') return 'check'
  if (status.value === 'empty') return 'minus'
  if (status.value === 'attention') return 'info'
  return 'warning'
})

const countLine = computed(() =>
  t('svc.ai.verdict.count', { ok: props.counts.ok, fail: props.counts.fail, skip: props.counts.sk })
)

const parts = computed(() => [
  { key: 'ok', labelKey: 'svc.ai.v.ok', cls: 'is-ok', n: props.counts.ok },
  { key: 'fail', labelKey: 'svc.ai.v.fail', cls: 'is-fail', n: props.counts.fail },
  { key: 'inc', labelKey: 'svc.ai.v.inconclusive', cls: 'is-warn', n: props.counts.inc },
  { key: 'nod', labelKey: 'svc.ai.v.no-data', cls: 'is-warn', n: props.counts.nod },
  { key: 'sk', labelKey: 'svc.ai.v.skipped', cls: 'is-sk', n: props.counts.sk }
])
const segments = computed(() => parts.value.filter((s) => s.n > 0))
const pct = (n) => (total.value ? (n / total.value) * 100 : 0)
</script>

<template>
  <section class="ai-header card">
    <div class="ai-header__top">
      <div class="ai-header__verdict" :class="'is-' + status" role="status">
        <span class="ai-header__badge"><Icon :name="statusIcon" :size="22" /></span>
        <span class="ai-header__verdict-text">
          <span class="ai-header__verdict-title">{{ t('svc.ai.verdict.' + status) }}</span>
          <span class="ai-header__verdict-sub">{{ countLine }}</span>
        </span>
      </div>
      <div class="ai-header__meter">
        <div class="ai-header__bar" role="img" :aria-label="countLine">
          <span
            v-for="s in segments"
            :key="s.key"
            class="ai-header__seg"
            :class="s.cls"
            :style="{ width: pct(s.n) + '%' }"
          ></span>
        </div>
        <div class="ai-header__legend">
          <span
            v-for="p in parts"
            :key="p.key"
            class="ai-header__legend-item"
            :class="{ 'is-zero': !p.n }"
          >
            <span class="ai-header__legend-dot" :class="p.cls"></span>
            {{ t(p.labelKey) }}
            <b class="ai-header__legend-value">{{ p.n }}</b>
          </span>
        </div>
      </div>
    </div>

    <div class="ai-header__meta">
      <div class="ai-header__cell">
        <span class="ai-header__label">{{ t('svc.ai.reportId') }}</span>
        <span class="ai-header__value ai-header__value--mono">{{ report.id }}</span>
      </div>
      <div class="ai-header__cell">
        <span class="ai-header__label">{{ t('svc.ai.created') }}</span>
        <span class="ai-header__value">{{ createdAgo }}</span>
        <span class="ai-header__value-sub">{{ createdExact }}</span>
      </div>
      <div class="ai-header__cell">
        <span class="ai-header__label">{{ t('svc.ai.periodRequested') }}</span>
        <span class="ai-header__value">{{ report.window }}</span>
      </div>
      <div class="ai-header__cell">
        <span class="ai-header__label">{{ t('svc.ai.actor') }}</span>
        <span class="ai-header__actor">
          <span class="ai-header__avatar">{{ (report.author || '?').trim().charAt(0).toUpperCase() }}</span>
          {{ report.author || '—' }}
        </span>
      </div>
    </div>

    <div v-if="warnings.length" class="ai-header__warn">
      <Icon name="warning" :size="15" />
      <ul class="ai-header__warn-list">
        <li v-for="(w, i) in warnings" :key="i">{{ w }}</li>
      </ul>
    </div>
  </section>
</template>
