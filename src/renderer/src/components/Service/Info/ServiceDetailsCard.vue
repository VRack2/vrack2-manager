<script setup>
import Icon from '../../Icon.vue'
import './service-details-card.css'

// Карточка «label → значение». Шаблон пришёл со страницы «Сервер»
// (ServerInfoPanel переиспользует этот компонент).
defineProps({
  icon: { type: String, default: 'info' },
  title: { type: String, required: true },
  rows: { type: Array, required: true } // [{ label, value }]
})
</script>

<template>
  <section class="svc-card card">
    <h3 class="svc-card__title">
      <span class="svc-card__icon"><Icon :name="icon" :size="15" /></span>
      {{ title }}
    </h3>
    <div v-for="r in rows" :key="r.label" class="svc-card__row">
      <span class="svc-card__label">{{ r.label }}</span>
      <b
        class="svc-card__value"
        :class="{ 'svc-card__value--path': r.path }"
        :title="r.value"
      >{{ r.value }}</b>
    </div>
  </section>
</template>
