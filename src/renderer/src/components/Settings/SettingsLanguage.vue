<script setup>
import { useI18n } from '../../composables/useI18n.js'

const { locale, setLocale, t } = useI18n()

const options = [
  { value: 'ru', labelKey: 'settings.language.ru' },
  { value: 'en', labelKey: 'settings.language.en' }
]
</script>

<template>
  <h3 class="settings__section-title">{{ t('settings.language') }}</h3>
  <div class="settings__options">
    <button
      v-for="o in options"
      :key="o.value"
      class="settings__option"
      :class="{ active: locale === o.value }"
      @click="setLocale(o.value)"
    >
      <span class="settings__option-label">{{ t(o.labelKey) }}</span>
      <span class="settings__option-check"></span>
    </button>
  </div>
</template>