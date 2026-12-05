<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { formatDuration } from '../../../utils/format-duration.js'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import './ai-verify-report-summary.css'

// Карточка «Итог»: крупный вердикт, сетка мета, предупреждения и вывод
// модели. Всё выводится из отчёта (id/ts/window/author/verdicts/summary).
const props = defineProps({
  report: { type: Object, required: true },
  warnings: { type: Array, default: () => [] }
})

const { t } = useI18n()

const ts = computed(() => Number(props.report.ts) || 0)
const createdAgo = computed(() => t('svc.ai.ago', { time: formatDuration(Date.now() - ts.value) }))
const createdExact = computed(() => `${fmtDate(ts.value)} ${fmtClock(ts.value)}`)

const counts = computed(() => {
  const v = (props.report.verdicts) || {}
  return { ok: v.ok || 0, fail: v.fail || 0, inc: v.inconclusive || 0, nod: v['no-data'] || 0, sk: v.skipped || 0 }
})
const total = computed(() => counts.value.ok + counts.value.fail + counts.value.inc + counts.value.nod + counts.value.sk)
const authorInitial = computed(() => (props.report.author || '?').trim().charAt(0).toUpperCase())
</script>

<template>
  <section class="ai-summary card">
    <div class="ai-summary__stats">
      <div class="ai-summary__stat">
        <span class="ai-summary__stat-icon"><Icon name="node" :size="22" /></span>
        <div class="ai-summary__stat-text">
          <span class="ai-summary__stat-value">{{ total }}</span>
          <span class="ai-summary__stat-label">{{ t('svc.ai.stat.total') }}</span>
        </div>
      </div>
      <div class="ai-summary__stat is-fail">
        <span class="ai-summary__stat-icon"><Icon name="warning" :size="22" /></span>
        <div class="ai-summary__stat-text">
          <span class="ai-summary__stat-value">{{ counts.fail }}</span>
          <span class="ai-summary__stat-label">{{ t('svc.ai.stat.fail') }}</span>
        </div>
      </div>
      <div class="ai-summary__stat is-skip">
        <span class="ai-summary__stat-icon"><Icon name="minus" :size="22" /></span>
        <div class="ai-summary__stat-text">
          <span class="ai-summary__stat-value">{{ counts.sk }}</span>
          <span class="ai-summary__stat-label">{{ t('svc.ai.stat.skip') }}</span>
        </div>
      </div>
      <div class="ai-summary__stat is-ok">
        <span class="ai-summary__stat-icon"><Icon name="check" :size="22" /></span>
        <div class="ai-summary__stat-text">
          <span class="ai-summary__stat-value">{{ counts.ok }}</span>
          <span class="ai-summary__stat-label">{{ t('svc.ai.stat.ok') }}</span>
        </div>
      </div>
    </div>

    <div class="ai-summary__grid">
      <div class="ai-summary__cell">
        <span class="ai-summary__label">{{ t('svc.ai.reportId') }}</span>
        <span class="ai-summary__value">{{ report.id }}</span>
      </div>
      <div class="ai-summary__cell">
        <span class="ai-summary__label">{{ t('svc.ai.created') }}</span>
        <span class="ai-summary__value">{{ createdAgo }}</span>
        <span class="ai-summary__value-sub">{{ createdExact }}</span>
      </div>
      <div class="ai-summary__cell">
        <span class="ai-summary__label">{{ t('svc.ai.periodRequested') }}</span>
        <span class="ai-summary__value">{{ report.window }}</span>
      </div>
      <div class="ai-summary__cell">
        <span class="ai-summary__label">{{ t('svc.ai.actor') }}</span>
        <span class="ai-summary__actor">
          <span class="ai-summary__avatar">{{ authorInitial }}</span>
          {{ report.author || '—' }}
        </span>
      </div>
    </div>

    <div v-if="warnings.length" class="ai-summary__warn">
      <Icon name="warning" :size="15" />
      <ul class="ai-summary__warn-list">
        <li v-for="(w, i) in warnings" :key="i">{{ w }}</li>
      </ul>
    </div>

    <div class="ai-summary__section">
      <span class="ai-summary__section-title">{{ t('svc.ai.summary') }}</span>
      <span class="ai-summary__section-line" />
      <span v-if="report.bundleHash" class="ai-summary__hash" :title="t('svc.ai.bundleTip', { hash: report.bundleHash })">
        <Icon name="hash" :size="11" />
        {{ report.bundleHash }}
      </span>
    </div>
    <pre v-if="report.summary" class="ai-summary__text">{{ report.summary }}</pre>
  </section>
</template>
