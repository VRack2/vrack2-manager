<script setup>
import { ref, computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import ModalBase from '../../Modal/ModalBase.vue'
import AiVerifyBundleView from './AiVerifyBundleView.vue'
import { bundleTabIds } from './bundle-tab-ids.js'
import './ai-verify-tabs.css'

// Модалка живого бандла из aiVerify: таббар в nav-зоне, тело — AiVerifyBundleView.
const props = defineProps({
  bundle: { type: Object, required: true },
  sid: { type: String, default: '' }
})
const emit = defineEmits(['close'])

const { t } = useI18n()

const LABELS = {
  metrics: 'svc.ai.metrics',
  devices: 'svc.ai.devices',
  logs: 'svc.ai.logs'
}

const tabIds = computed(() => bundleTabIds(props.bundle))
const active = ref('')
const activeTab = computed(() => (tabIds.value.includes(active.value) ? active.value : tabIds.value[0] || ''))
</script>

<template>
  <ModalBase width="860px" height="min(900px, 92vh)" :close-label="t('common.cancel')" @close="emit('close')">
    <template #nav>
      <div v-if="tabIds.length" class="ai-tabs ai-tabs--fill" role="tablist">
        <button
          v-for="id in tabIds"
          :key="id"
          type="button"
          role="tab"
          class="sess-nav__item"
          :class="{ active: activeTab === id }"
          :aria-selected="activeTab === id"
          @click="active = id"
        >
          {{ t(LABELS[id]) }}
        </button>
      </div>
    </template>
    <AiVerifyBundleView :bundle="bundle" :sid="sid" :active-tab="activeTab" />
  </ModalBase>
</template>
