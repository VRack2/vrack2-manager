<script setup>
import { useI18n } from '../../composables/useI18n.js'

const { t } = useI18n()
defineProps({
  vendors: { type: Array, default: () => [] },
  selected: { type: String, default: null }
})
const emit = defineEmits(['select'])
</script>

<template>
  <div class="vendor-list">
    <div class="vendor-list__head">
      <h2 class="vendor-list__title">{{ t('devices.vendors') }}</h2>
    </div>
    <p v-if="!vendors.length" class="vendor-list__empty">{{ t('devices.noVendors') }}</p>
    <ul v-else class="vendor-list__items">
      <li
        v-for="v in vendors"
        :key="v"
        class="vendor-list__item"
        :class="{ active: v === selected }"
        @click="emit('select', v)"
      >
        {{ v }}
      </li>
    </ul>
  </div>
</template>