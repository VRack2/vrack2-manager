<script setup>
import { formatRange } from '../../../utils/format-time.js'
import './journal-breadcrumbs.css'

const props = defineProps({
  rootLabel: { type: String, default: '' },
  stack: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false }
})
const emit = defineEmits(['select-level'])

const on = (levelIndex) => {
  if (props.disabled) return
  emit('select-level', levelIndex)
}
</script>

<template>
  <div v-if="stack.length" class="jrn-bc">
    <button type="button" class="jrn-bc__crumb" :disabled="disabled" @click="on(-1)">
      {{ rootLabel }}
    </button>
    <template v-for="(level, i) in stack" :key="'crumb-' + i">
      <span class="jrn-bc__sep">
        <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true">
          <path
            d="M6 4l4 4-4 4"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </span>
      <button
        type="button"
        class="jrn-bc__crumb"
        :class="{ current: i === stack.length - 1 }"
        :disabled="disabled"
        @click="on(i)"
      >
        {{ formatRange(level.t, level.e) }}
      </button>
    </template>
  </div>
</template>
