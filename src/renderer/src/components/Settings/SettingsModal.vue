<script setup>
import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import SettingsAppearance from './SettingsAppearance.vue'
import SettingsLanguage from './SettingsLanguage.vue'
import SettingsMcp from './SettingsMcp.vue'
import ModalBase from '../Modal/ModalBase.vue'
import './settings.css'

const emit = defineEmits(['close'])
const { t } = useI18n()

const tab = ref('appearance')
const tabs = [
  { name: 'appearance', labelKey: 'settings.tabAppearance' },
  { name: 'language', labelKey: 'settings.tabLanguage' },
  { name: 'mcp', labelKey: 'settings.tabMcp' }
]
</script>

<template>
  <ModalBase
    :title="t('settings.title')"
    width="460px"
    :close-label="t('settings.close')"
    :body-padded="false"
    @close="emit('close')"
  >
    <div class="settings__tabs">
      <button
        v-for="tb in tabs"
        :key="tb.name"
        class="settings__tab"
        :class="{ active: tab === tb.name }"
        @click="tab = tb.name"
      >
        {{ t(tb.labelKey) }}
      </button>
    </div>
    <div class="settings__body">
      <SettingsAppearance v-if="tab === 'appearance'" />
      <SettingsLanguage v-else-if="tab === 'language'" />
      <SettingsMcp v-else-if="tab === 'mcp'" />
    </div>
  </ModalBase>
</template>