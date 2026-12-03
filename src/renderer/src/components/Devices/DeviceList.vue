<script setup>
import { useI18n } from '../../composables/useI18n.js'

const { t } = useI18n()
defineProps({
  vendor: { type: String, default: null },
  devices: { type: Array, default: () => [] },
  selected: { type: String, default: null }
})
const emit = defineEmits(['select'])
</script>

<template>
  <div class="device-list">
    <div class="device-list__head">
      <h2 class="device-list__title">{{ t('devices.devices') }}</h2>
      <span v-if="vendor" class="device-list__vendor">{{ vendor }}</span>
    </div>
    <p v-if="!devices.length" class="device-list__empty">{{ t('devices.noDevices') }}</p>
    <ul v-else class="device-list__items">
      <li
        v-for="d in devices"
        :key="d"
        class="device-list__item"
        :class="{ active: d === selected }"
        @click="emit('select', d)"
      >
        {{ d }}
      </li>
    </ul>
  </div>
</template>