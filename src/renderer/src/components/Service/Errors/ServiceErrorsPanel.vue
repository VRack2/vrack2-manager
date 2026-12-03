<script setup>
import { ref, watch, onMounted } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import ServiceErrorItem from './ServiceErrorItem.vue'
import './service-errors-panel.css'

// Раздел «Ошибки» сервиса: список serviceErrors, обновляется при изменении счётчика.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true },
  errors: { type: Number, default: 0 }
})

const { t } = useI18n()
const items = ref([])
const error = ref(null)

async function load() {
  error.value = null
  const res = await props.command('serviceErrors', { service: props.sid })
  if (res.ok) items.value = Array.isArray(res.data) ? res.data : []
  else {
    items.value = []
    error.value = res.error || 'serviceErrors failed'
  }
}

onMounted(load)

watch(
  () => [props.sid, props.errors],
  load
)
</script>

<template>
  <div class="svc-errors">
    <header class="svc-errors__head">
      <h1 class="svc-errors__title">{{ t('svc.errors') }}</h1>
      <span class="svc-errors__count" :class="{ 'is-none': !errors }">{{ errors }}</span>
    </header>

    <section v-if="errors || items.length" class="svc-errors__list">
      <h3 class="svc-errors__list-title">{{ t('svc.errorsTitle', { n: errors }) }}</h3>
      <p v-if="error" class="notice">{{ error }}</p>
      <ServiceErrorItem v-for="(e, i) in items" :key="i" :error="e" />
      <p v-if="!items.length && !error" class="notice">—</p>
    </section>
    <p v-else class="notice">{{ t('svc.errorsEmpty') }}</p>
  </div>
</template>
