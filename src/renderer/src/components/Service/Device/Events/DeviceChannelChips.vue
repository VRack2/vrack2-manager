<script setup>
import { CHANNEL_TARGETS } from './channel-targets.js'
import './device-channel-chips.css'

// Чипы подключаемых каналов устройства: клик — subscribe/unsubscribe в main.
const props = defineProps({
  targets: { type: Array, required: true },
})
const emit = defineEmits(['toggle'])

const isActive = (target) => props.targets.includes(target)
</script>

<template>
  <div class="dev-chips">
    <button
      v-for="ch in CHANNEL_TARGETS"
      :key="ch.target"
      type="button"
      class="dev-chips__chip"
      :class="[ch.chipClass, { active: isActive(ch.target) }]"
      :aria-pressed="String(isActive(ch.target))"
      @click="emit('toggle', ch.target, !isActive(ch.target))"
    >
      {{ ch.target }}
    </button>
  </div>
</template>
