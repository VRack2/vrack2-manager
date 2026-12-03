<script setup>
import { useTheme } from '../../composables/useTheme.js'
import { useI18n } from '../../composables/useI18n.js'

const { theme, setTheme } = useTheme()
const { t } = useI18n()

const options = [
  { value: 'dark', labelKey: 'settings.theme.dark' },
  { value: 'light', labelKey: 'settings.theme.light' },
  { value: 'phpbb', labelKey: 'settings.theme.phpbb' },
  { value: 'monokai', labelKey: 'settings.theme.monokai' },
  { value: 'rp-green', labelKey: 'settings.theme.rp-green' }
]
</script>

<template>
  <h3 class="settings__section-title">{{ t('settings.theme') }}</h3>
  <div class="settings__options">
    <button
      v-for="o in options"
      :key="o.value"
      class="settings__option"
      :class="{ active: theme === o.value }"
      @click="setTheme(o.value)"
    >
      <span class="settings__option-label">{{ t(o.labelKey) }}</span>
      <span class="settings__option-check"></span>
    </button>
  </div>
</template>