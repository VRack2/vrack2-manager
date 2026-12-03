<script setup>
import { computed } from 'vue'
import './level-badge.css'

const props = defineProps({
  level: { type: Number, default: 1 }
})

const cls = computed(() => {
  const lv = props.level
  return lv === 1 || lv === 2 || lv === 3 ? 'lv-' + lv : 'lv-other'
})
</script>

<template>
  <span class="level-badge" :class="cls">Level {{ level }}</span>
</template>