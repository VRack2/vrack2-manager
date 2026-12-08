<script setup>
import { ref, computed, onMounted } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import ModalBase from '../../Modal/ModalBase.vue'
import AiVerifyReportHeader from './AiVerifyReportHeader.vue'
import AiVerifyReportSummary from './AiVerifyReportSummary.vue'
import AiVerifyVerdictList from './AiVerifyVerdictList.vue'
import AiVerifyAutoVerdicts from './AiVerifyAutoVerdicts.vue'
import AiVerifyEvidenceDevices from './AiVerifyEvidenceDevices.vue'
import AiVerifyEvidenceMetrics from './AiVerifyEvidenceMetrics.vue'
import AiVerifyEvidenceLogs from './AiVerifyEvidenceLogs.vue'
import { normalizeAutoVerdicts } from './normalize-auto-verdicts.js'
import { bundleTabIds } from './bundle-tab-ids.js'
import './ai-verify-tabs.css'
import './ai-verify-report-modal.css'

// Один отчёт (aiVerifyReportGet): заголовок с id, вкладки Итог/Проверки/
// Устройства/Метрики/События. bundle=null у анализов без улик; found:false —
// не ошибка: отчёт мог не пережить рестарт мастера.
const props = defineProps({
  command: { type: Function, required: true },
  reportId: { type: String, required: true },
  sid: { type: String, default: '' },
  points: { type: Array, default: () => [] }
})
const emit = defineEmits(['close'])

const { t } = useI18n()
const data = ref(null)
const missing = ref(false)
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  const res = await props.command('aiVerifyReportGet', { id: props.reportId })
  if (res.ok && res.data && res.data.found) data.value = res.data
  else if (res.ok && res.data && res.data.found === false) missing.value = true
  else error.value = res.error || 'aiVerifyReportGet failed'
  loading.value = false
})

const report = computed(() => data.value && data.value.report)
const bundle = computed(() => (data.value && data.value.bundle) || null)
const verdicts = computed(() => (data.value && Array.isArray(data.value.verdicts) ? data.value.verdicts : []))
const devices = computed(() => (bundle.value && Array.isArray(bundle.value.devices) ? bundle.value.devices : []))
const logs = computed(() => (bundle.value && Array.isArray(bundle.value.logs) ? bundle.value.logs : []))
const metrics = computed(() => (bundle.value && bundle.value.metrics) || {})
const autoVerdicts = computed(() => (bundle.value ? normalizeAutoVerdicts(bundle.value.autoVerdicts) : []))
const truncated = computed(() => (bundle.value && Array.isArray(bundle.value.truncated) ? bundle.value.truncated : []))
const missingEv = computed(() => (bundle.value && Array.isArray(bundle.value.missing) ? bundle.value.missing : []))
const specErrors = computed(() => (bundle.value && Array.isArray(bundle.value.specErrors) ? bundle.value.specErrors : []))

const counts = computed(() => {
  const v = (report.value && report.value.verdicts) || {}
  return { ok: v.ok || 0, fail: v.fail || 0, inc: v.inconclusive || 0, nod: v['no-data'] || 0, sk: v.skipped || 0 }
})

const BUNDLE_LABELS = {
  devices: 'svc.ai.devices',
  metrics: 'svc.ai.metrics',
  logs: 'svc.ai.logs'
}

const tabs = computed(() => {
  const list = [{ id: 'summary', label: t('svc.ai.tabSummary') }]
  if (verdicts.value.length) list.push({ id: 'checks', label: t('svc.ai.tabVerdicts') })
  for (const id of bundleTabIds(bundle.value)) list.push({ id, label: t(BUNDLE_LABELS[id]) })
  return list
})

const active = ref('')
const activeTab = computed(() => {
  if (tabs.value.some((x) => x.id === active.value)) return active.value
  return tabs.value[0].id
})

const warnings = computed(() => {
  const out = []
  if (truncated.value.length) out.push(t('svc.ai.truncated', { n: truncated.value.join(', ') }))
  if (missingEv.value.length) out.push(t('svc.ai.missing', { n: missingEv.value.join(', ') }))
  if (specErrors.value.length) out.push(t('svc.ai.specErrors', { n: specErrors.value.join('; ') }))
  return out
})
</script>

<template>
  <ModalBase width="900px" height="min(900px, 92vh)" :close-label="t('common.cancel')" @close="emit('close')">
    <template #nav>
      <div v-if="data" class="ai-tabs ai-tabs--fill" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="sess-nav__item"
          :class="{ active: activeTab === tab.id }"
          :aria-selected="activeTab === tab.id"
          @click="active = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>
    </template>
    <p v-if="loading" class="notice">{{ t('svc.ai.loading') }}</p>
    <p v-else-if="missing" class="notice">{{ t('svc.ai.checkGone') }}</p>
    <p v-else-if="error" class="notice">{{ error }}</p>
    <div v-else class="ai-check">
      <AiVerifyReportHeader :report="report" :counts="counts" :warnings="warnings" />
      <template v-if="activeTab === 'summary'">
        <AiVerifyReportSummary :report="report" />
        <p v-if="!bundle" class="notice">{{ t('svc.ai.reportNoEvidence') }}</p>
      </template>
      <section v-else-if="activeTab === 'checks'">
        <AiVerifyVerdictList :verdicts="verdicts" :points="points" />
        <template v-if="autoVerdicts.length">
          <h3 class="ai-check__h ai-check__h--sub">{{ t('svc.ai.autoVerdicts') }}</h3>
          <AiVerifyAutoVerdicts :verdicts="autoVerdicts" />
        </template>
      </section>
      <AiVerifyEvidenceDevices
        v-else-if="activeTab === 'devices'"
        :devices="devices"
        :sid="sid"
        :structure="bundle && bundle.structure"
      />
      <AiVerifyEvidenceMetrics v-else-if="activeTab === 'metrics'" :metrics="metrics" :period="report.window" />
      <AiVerifyEvidenceLogs v-else-if="activeTab === 'logs'" :logs="logs" :sid="sid" />
    </div>
  </ModalBase>
</template>
