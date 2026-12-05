<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import './ai-verify-verdict-list.css'

// Список вердиктов модели по точкам спеки: бейдж, id точки, обоснование.
defineProps({
  verdicts: { type: Array, required: true }
})

const { t } = useI18n()
</script>

<template>
  <ul class="ai-vl">
    <li v-for="(v, i) in verdicts" :key="i">
      <span class="ai-vl__verdict" :class="'is-' + v.verdict">{{ t('svc.ai.v.' + v.verdict) }}</span>
      <span class="ai-vl__point">{{ v.point }}</span>
      <span class="ai-vl__reason" :title="[v.reason, v.note].filter(Boolean).join(' | ')">
        {{ v.reason }}<i v-if="v.note"> — {{ v.note }}</i>
      </span>
    </li>
  </ul>
</template>
