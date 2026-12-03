<script setup>
import './device-info-port.css'

// Одна строка порта в карточке информации об устройстве: маркер типа,
// имя, флаг обязательности/динамичности, тип и описание.
defineProps({
  name: { type: String, required: true },
  port: { type: Object, required: true }
})
</script>

<template>
  <div class="dev-port">
    <span class="dev-port__dot" :class="'dev-port__dot--' + (port.type || 'standart')"></span>
    <span class="dev-port__text">
      <b class="dev-port__name">{{ name }}</b>
      <template v-if="port.required">*</template>
      <template v-if="port.dynamic">[0]</template>
      <span class="dev-port__type">({{ port.type }})</span>
      <span v-if="port.description" class="dev-port__desc"> - {{ port.description }}</span>
    </span>
  </div>
</template>
