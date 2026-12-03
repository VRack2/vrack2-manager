<script setup>
import './device-info-entry.css'

// Одна строка экшена/метрики/опции в карточке информации об устройстве.
defineProps({
  name: { type: String, required: true },
  item: { type: Object, required: true }
})
</script>

<template>
  <div class="dev-entry">
    <b class="dev-entry__name">{{ name }}</b>
    <span v-if="item.type" class="dev-entry__type">({{ item.type }})</span>
    <span v-if="item.description" class="dev-entry__desc"> - {{ item.description }}</span>
  </div>
</template>
