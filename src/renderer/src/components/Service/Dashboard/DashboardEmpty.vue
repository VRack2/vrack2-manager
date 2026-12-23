<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import './dashboard-empty.css'

// Пустое состояние дашборда: файла нет — это НЕ ошибка, показываем заглушку
// и путь, где файл мог бы лежать (если платформа его назвала).
defineProps({
  path: { type: String, default: null }
})

const { t } = useI18n()
</script>

<template>
  <div class="dash-empty notice">
    <p class="dash-empty__text">{{ t('svc.dash.empty') }}</p>
    <p v-if="path" class="dash-empty__path">{{ t('svc.dash.emptyPath', { path }) }}</p>
  </div>
</template>