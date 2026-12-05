<script setup>
import './ai-verify-auto-verdicts.css'

// Чипы pre-вердиктов движка из бандла: point: verdict.
defineProps({
  verdicts: { type: Array, required: true }
})
</script>

<template>
  <div class="ai-av">
    <span v-for="a in verdicts" :key="a.point" class="ai-av__chip" :class="'is-' + a.verdict">
      {{ a.point }}: {{ a.verdict }}
    </span>
  </div>
</template>
