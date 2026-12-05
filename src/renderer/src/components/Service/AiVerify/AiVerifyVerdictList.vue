<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import './ai-verify-verdict-list.css'

// Список вердиктов модели по точкам спеки: провал/неопределённость сверху,
// не разобравшиеся — бледной группой внизу. В строке: бейдж, id точки,
// severity/tier/утверждение из спеки, обоснование и хеш улик вердикта.
const props = defineProps({
  verdicts: { type: Array, required: true },
  points: { type: Array, default: () => [] }
})

const { t } = useI18n()

const SKIPPED_REASON = 'not answered in this report'
const ORDER = { fail: 0, inconclusive: 1, 'no-data': 2, ok: 3, skipped: 4 }

const rows = computed(() =>
  [...props.verdicts].sort((a, b) => (ORDER[a.verdict] ?? 5) - (ORDER[b.verdict] ?? 5))
)

const pointById = computed(() => {
  const m = new Map()
  for (const p of props.points || []) if (p && p.id) m.set(p.id, p)
  return m
})

function specOf(point) {
  return pointById.value.get(point) || null
}

function reasonText(v) {
  if (v.verdict === 'skipped' && v.reason === SKIPPED_REASON) return t('svc.ai.reasonSkipped')
  return v.reason
}

function exact(ts) {
  return `${fmtDate(Number(ts))} ${fmtClock(Number(ts) || 0)}`
}
</script>

<template>
  <ul class="ai-vl">
    <li
      v-for="(v, i) in rows"
      :key="i"
      class="ai-vl__item"
      :class="{ 'is-skipped': v.verdict === 'skipped' || v.verdict === 'no-data' }"
    >
      <div class="ai-vl__head">
        <span class="ai-vl__verdict" :class="'is-' + v.verdict">{{ t('svc.ai.v.' + v.verdict) }}</span>
        <code class="ai-vl__point">{{ v.point }}</code>
        <span class="ai-vl__spacer" />
        <span
          v-if="specOf(v.point) && specOf(v.point).severity"
          class="ai-vl__sev"
          :class="'is-' + specOf(v.point).severity"
          :title="t('svc.ai.sevTip')"
        >{{ t('svc.ai.label.sev') }} {{ t('svc.ai.sev.' + specOf(v.point).severity) }}</span>
        <span v-if="specOf(v.point) && specOf(v.point).tier" class="ai-vl__tier" :title="t('svc.ai.tierTip')">
          {{ t('svc.ai.label.tier') }} {{ specOf(v.point).tier }}
        </span>
        <span v-if="v.bundleHash" class="ai-vl__hash" :title="t('svc.ai.bundleTip', { hash: v.bundleHash })">
          {{ t('svc.ai.label.evidence') }} {{ v.bundleHash.slice(0, 8) }}
        </span>
        <span v-else class="ai-vl__hash ai-vl__hash--none" :title="exact(v.ts)">{{ t('svc.ai.noBundle') }}</span>
      </div>
      <template v-if="specOf(v.point) && specOf(v.point).claim">
        <p class="ai-vl__label">{{ t('svc.ai.label.claim') }}</p>
        <p class="ai-vl__claim">{{ specOf(v.point).claim }}</p>
      </template>
      <p class="ai-vl__label">{{ t('svc.ai.label.reason') }}</p>
      <p class="ai-vl__reason">
        {{ reasonText(v) }}<span v-if="v.note" class="ai-vl__note"> — {{ v.note }}</span>
      </p>
    </li>
  </ul>
</template>
