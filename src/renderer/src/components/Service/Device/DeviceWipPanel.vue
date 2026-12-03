<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import './device-view.css'

// Заглушка для вкладок устройства («Порты», «События & Данные»), ещё не реализованных.
const { t } = useI18n()
</script>

<template>
  <p class="svc-dev__wip">{{ t('svc.devWip') }}</p>
</template>
