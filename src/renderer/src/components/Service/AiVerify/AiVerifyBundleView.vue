<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import AiVerifyEvidenceDevices from './AiVerifyEvidenceDevices.vue'
import AiVerifyEvidenceMetrics from './AiVerifyEvidenceMetrics.vue'
import AiVerifyEvidenceLogs from './AiVerifyEvidenceLogs.vue'
import AiVerifyAutoVerdicts from './AiVerifyAutoVerdicts.vue'
import { normalizeAutoVerdicts } from './normalize-auto-verdicts.js'
import './ai-verify-bundle-view.css'

// Тело бандла улик (aiVerify/aiVerifyEvidence): мета снимка, предупреждения
// о бюджете, auto-вердикты и панель активной секции (табы — у модалки).
const props = defineProps({
  bundle: { type: Object, required: true },
  sid: { type: String, default: '' },
  activeTab: { type: String, default: '' }
})

const { t } = useI18n()

const devices = computed(() => (Array.isArray(props.bundle.devices) ? props.bundle.devices : []))
const logs = computed(() => (Array.isArray(props.bundle.logs) ? props.bundle.logs : []))
const autoVerdicts = computed(() => normalizeAutoVerdicts(props.bundle.autoVerdicts))
const truncated = computed(() => (Array.isArray(props.bundle.truncated) ? props.bundle.truncated : []))
const missing = computed(() => (Array.isArray(props.bundle.missing) ? props.bundle.missing : []))
const specErrors = computed(() => (Array.isArray(props.bundle.specErrors) ? props.bundle.specErrors : []))
</script>

<template>
  <div class="ai-bundle">
    <div class="ai-bundle__meta">
      <span class="ai-bundle__hash" :title="bundle.bundleHash">{{ (bundle.bundleHash || '').slice(0, 16) }}</span>
      <span>{{ bundle.window }}</span>
      <span v-if="bundle.specVersion">spec v{{ bundle.specVersion }}</span>
      <span :class="bundle.serviceState && bundle.serviceState.run ? 'is-run' : 'is-stop'">
        service {{ bundle.serviceState && bundle.serviceState.run ? 'run' : 'stop' }}
      </span>
      <span v-if="bundle.serviceState && bundle.serviceState.errors">{{ t('svc.ai.svcErrors', { n: bundle.serviceState.errors }) }}</span>
      <span v-if="bundle.structure">{{ t('svc.ai.structure', { d: (bundle.structure.digest || '').slice(0, 8), n: bundle.structure.devices ?? '—' }) }}</span>
    </div>

    <div v-if="truncated.length || missing.length || specErrors.length" class="ai-bundle__warn">
      <p v-if="truncated.length" class="ai-bundle__warn-line">{{ t('svc.ai.truncated', { n: truncated.join(', ') }) }}</p>
      <p v-if="missing.length" class="ai-bundle__warn-line">{{ t('svc.ai.missing', { n: missing.join(', ') }) }}</p>
      <p v-if="specErrors.length" class="ai-bundle__warn-line">{{ t('svc.ai.specErrors', { n: specErrors.join('; ') }) }}</p>
    </div>

    <AiVerifyAutoVerdicts v-if="autoVerdicts.length" :verdicts="autoVerdicts" />

    <AiVerifyEvidenceMetrics v-if="activeTab === 'metrics'" :metrics="bundle.metrics || {}" :period="bundle.window" />
    <AiVerifyEvidenceDevices v-else-if="activeTab === 'devices'" :devices="devices" :sid="sid" />
    <AiVerifyEvidenceLogs v-else-if="activeTab === 'logs'" :logs="logs" :sid="sid" />
    <p v-else class="notice">{{ t('svc.ai.noData') }}</p>
  </div>
</template>
