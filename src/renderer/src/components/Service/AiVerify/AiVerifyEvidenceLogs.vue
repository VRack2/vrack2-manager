<script setup>
import { hmsLabel } from '../../../utils/format-time.js'
import './ai-verify-evidence-logs.css'

// События канал-лог из бандла улик.
defineProps({
  logs: { type: Array, required: true }
})
</script>

<template>
  <ul class="ai-evl">
    <li v-for="(l, i) in logs" :key="i">
      <span class="ai-evl__ts">{{ hmsLabel(Number(l.t)) }}</span>
      <span class="ai-evl__type">{{ l.type }}</span>
      <span class="ai-evl__device">{{ l.device }}</span>
      <span>{{ l.value }}</span>
    </li>
  </ul>
</template>
