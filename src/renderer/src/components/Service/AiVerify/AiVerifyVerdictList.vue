<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import './ai-verify-verdict-list.css'

// Вердикты модели по точкам спеки. Разобравшиеся — карточки с акцентом
// вердикта: иконка, имя точки первичным текстом, мета одной строкой (важ-
// ность/метод/улики), утверждение цитатой, обоснование — главным блоком
// после разделителя. Пропущенные — одна приглушённая группа списком.
const props = defineProps({
  verdicts: { type: Array, required: true },
  points: { type: Array, default: () => [] }
})

const { t } = useI18n()

const SKIPPED_REASON = 'not answered in this report'
const ORDER = { fail: 0, inconclusive: 1, 'no-data': 2, ok: 3, skipped: 4 }
const ICONS = { ok: 'check', fail: 'close', inconclusive: 'info', 'no-data': 'minus' }

const sorted = computed(() =>
  [...props.verdicts].sort((a, b) => (ORDER[a.verdict] ?? 5) - (ORDER[b.verdict] ?? 5))
)
const judged = computed(() => sorted.value.filter((v) => v.verdict !== 'skipped'))
const quiet = computed(() => sorted.value.filter((v) => v.verdict === 'skipped'))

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
    <li v-for="(v, i) in judged" :key="i" class="ai-vl__item" :class="'is-' + v.verdict">
      <div class="ai-vl__icon" :class="'is-' + v.verdict">
        <Icon :name="ICONS[v.verdict]" :size="18" />
      </div>
      <div class="ai-vl__main">
        <div class="ai-vl__head">
          <code class="ai-vl__point">{{ v.point }}</code>
          <span class="ai-vl__spacer" />
          <span class="ai-vl__verdict" :class="'is-' + v.verdict">{{ t('svc.ai.v.' + v.verdict) }}</span>
        </div>
        <p class="ai-vl__meta">
          <template v-if="specOf(v.point) && specOf(v.point).severity">
            <span
              class="ai-vl__sev-dot"
              :class="'is-' + specOf(v.point).severity"
              :title="t('svc.ai.sevTip')"
            />
            <span class="ai-vl__sev-word" :class="'is-' + specOf(v.point).severity">
              {{ t('svc.ai.sev.' + specOf(v.point).severity) }}
            </span>
            <span class="ai-vl__meta-sep">·</span>
          </template>
          <template v-if="specOf(v.point) && specOf(v.point).tier">
            <span>{{ t('svc.ai.label.tier') }} {{ specOf(v.point).tier }}</span>
            <span class="ai-vl__meta-sep">·</span>
          </template>
          <span v-if="v.bundleHash" class="ai-vl__hash" :title="t('svc.ai.bundleTip', { hash: v.bundleHash })">
            {{ t('svc.ai.label.evidence') }} {{ v.bundleHash.slice(0, 8) }}
          </span>
          <span v-else :title="exact(v.ts)">{{ t('svc.ai.noBundle') }}</span>
        </p>
        <p v-if="specOf(v.point) && specOf(v.point).claim" class="ai-vl__claim">{{ specOf(v.point).claim }}</p>
        <div class="ai-vl__reason-block">
          <p class="ai-vl__label">{{ t('svc.ai.label.reason') }}</p>
          <p class="ai-vl__reason">
            {{ reasonText(v) }}<span v-if="v.note" class="ai-vl__note"> — {{ v.note }}</span>
          </p>
        </div>
      </div>
    </li>

    <li v-if="quiet.length" class="ai-vl__quiet">
      <div class="ai-vl__quiet-head">
        <Icon name="minus" :size="13" />
        {{ t('svc.ai.v.skipped') }} · {{ quiet.length }}
      </div>
      <div v-for="(v, i) in quiet" :key="'q' + i" class="ai-vl__quiet-row">
        <span
          v-if="specOf(v.point) && specOf(v.point).severity"
          class="ai-vl__sev-dot is-quiet"
          :title="t('svc.ai.sev.' + specOf(v.point).severity)"
        />
        <code class="ai-vl__quiet-point">{{ v.point }}</code>
        <span class="ai-vl__quiet-reason">{{ reasonText(v) }}</span>
      </div>
    </li>
  </ul>
</template>
