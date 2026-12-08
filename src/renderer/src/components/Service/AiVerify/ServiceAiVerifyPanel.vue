<script setup>
import { reactive, ref, watch, onMounted, computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { AiVerifyState } from '../../../stores/ai-verify-state.js'
import AiVerifySpecCard from './AiVerifySpecCard.vue'
import AiVerifyBundleModal from './AiVerifyBundleModal.vue'
import AiVerifyReportFeed from './AiVerifyReportFeed.vue'
import AiVerifyReportModal from './AiVerifyReportModal.vue'
import './ai-verify-panel.css'
import './ai-verify-tabs.css'

// Раздел «AI Проверки»: лента отчётов и спецификация. Красная строка ленты —
// единственный сигнал внимания. Вердикты пишет модель по MCP; панель
// наблюдает и позволяет заново собрать бандл улик.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true }
})

const { t } = useI18n()
const state = reactive(new AiVerifyState(props.sid))
const tab = ref('checks')
const loading = ref(false)
const busy = ref(false)
const notice = ref('')
const bundle = ref(null)
const checkId = ref(null)
const feed = ref(null)

const tabs = computed(() => [
  { key: 'checks', labelKey: 'svc.ai.tabChecks' },
  { key: 'spec', labelKey: 'svc.ai.tabSpec' }
])

async function loadSpec() {
  loading.value = true
  notice.value = ''
  await state.loadSpec(props.command)
  if (state.specError && !state.specError.includes('SPEC')) notice.value = state.specError
  loading.value = false
}

async function refreshAll() {
  await loadSpec()
  await feed.value?.reload()
}

async function rebuild() {
  busy.value = true
  notice.value = ''
  const res = await state.collectEvidence(props.command)
  if (res.ok && res.data && typeof res.data === 'object') {
    bundle.value = res.data
  } else {
    notice.value = res.error || 'aiVerifyEvidence failed'
  }
  busy.value = false
}

onMounted(loadSpec)
watch(() => props.sid, (sid) => {
  state.sid = sid
  loadSpec()
})
</script>

<template>
  <div class="ai-panel">
    <header class="ai-panel__head">
      <h1 class="ai-panel__title">{{ t('svc.aiverify') }}</h1>
      <span class="ai-panel__spacer" />
      <button type="button" class="ai-panel__btn" :title="t('svc.ai.rebuildTip')" :disabled="busy" @click="rebuild">
        <Icon name="restart" :size="14" />
        {{ busy ? '…' : t('svc.ai.rebuild') }}
      </button>
      <button type="button" class="ai-panel__btn ai-panel__btn--icon" :title="t('svc.ai.refresh')" :disabled="loading" @click="refreshAll">
        <Icon name="refresh" :size="14" />
      </button>
    </header>

    <nav class="ai-panel__tabs ai-tabs">
      <button
        v-for="tb in tabs"
        :key="tb.key"
        type="button"
        class="sess-nav__item"
        :class="{ active: tb.key === tab }"
        @click="tab = tb.key"
      >
        {{ t(tb.labelKey) }}
      </button>
    </nav>

    <p v-if="notice" class="notice">{{ notice }}</p>

    <AiVerifyReportFeed
      v-if="tab === 'checks'"
      ref="feed"
      :key="'feed-' + sid"
      :command="command"
      :sid="sid"
      @open="checkId = $event"
    />

    <AiVerifySpecCard v-if="tab === 'spec' && state.spec" :spec="state.spec" />
    <p v-else-if="tab === 'spec' && !loading" class="notice">{{ state.specError || t('svc.ai.noData') }}</p>

    <AiVerifyBundleModal v-if="bundle" :bundle="bundle" :sid="sid" @close="bundle = null" />

    <AiVerifyReportModal
      v-if="checkId"
      :command="command"
      :report-id="checkId"
      :sid="sid"
      :points="(state.spec && state.spec.points) || []"
      @close="checkId = null"
    />
  </div>
</template>
