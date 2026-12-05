<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import './ai-verify-report-summary.css'

// Блок «Вывод»: текст модели и хеш бандла. Вердикт, распределение и мета
// вынесены в AiVerifyReportHeader.
defineProps({
  report: { type: Object, required: true }
})

const { t } = useI18n()
</script>

<template>
  <section class="ai-summary card">
    <div class="ai-summary__section">
      <span class="ai-summary__section-title">{{ t('svc.ai.summary') }}</span>
      <span class="ai-summary__section-line" />
      <span v-if="report.bundleHash" class="ai-summary__hash" :title="t('svc.ai.bundleTip', { hash: report.bundleHash })">
        <Icon name="hash" :size="11" />
        {{ report.bundleHash }}
      </span>
    </div>
    <p v-if="!report.summary" class="notice">{{ t('svc.ai.noData') }}</p>
    <pre v-else class="ai-summary__text">{{ report.summary }}</pre>
  </section>
</template>
