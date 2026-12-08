<script setup>
import { useI18n } from '../../../../composables/useI18n.js'
import JsonValueNode from '../../../Events/JsonValueNode.vue'
import './device-data-card.css'

// Карточка «Данные»: shares с render-канала устройства (JSON-дерево).
defineProps({
  data: { type: null, default: null },
})

const { t } = useI18n()
</script>

<template>
  <section class="dev-data">
    <h3 class="dev-data__title">{{ t('svc.devDataTitle') }}</h3>
    <div class="dev-data__body">
      <JsonValueNode v-if="data !== null && data !== undefined" :value="data" :root="true" />
      <p v-else class="dev-data__empty">{{ t('svc.devDataEmpty') }}</p>
    </div>
  </section>
</template>
