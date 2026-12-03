<script setup>
import { useI18n } from '../../composables/useI18n.js'
import './chart-toolbar.css'

// Переиспользуемая панель управления графиками: период, обновление, высота, масштаб.
const props = defineProps({
  periodMs: { type: Number, required: true },
  intervalMs: { type: Number, required: true },
  size: { type: String, required: true },
  vAlign: { type: Number, required: true }
})

const emit = defineEmits(['update:period', 'update:interval', 'update:size', 'update:valign'])

const { t } = useI18n()

const HOUR = 3600 * 1000
const periods = [
  { value: 1 * HOUR, labelKey: 'home.period.1h' },
  { value: 6 * HOUR, labelKey: 'home.period.6h' },
  { value: 24 * HOUR, labelKey: 'home.period.24h' }
]
const intervals = [
  { value: 5000, labelKey: 'home.refresh.5s' },
  { value: 15000, labelKey: 'home.refresh.15s' },
  { value: 60000, labelKey: 'home.refresh.60s' }
]
const sizes = [
  { value: 'low', labelKey: 'home.height.low' },
  { value: 'middle', labelKey: 'home.height.middle' },
  { value: 'high', labelKey: 'home.height.high' }
]
</script>

<template>
  <div class="chart-toolbar card">
    <div class="chart-toolbar__group">
      <label class="chart-toolbar__field">
        <span class="chart-toolbar__label">{{ t('home.toolbar.period') }}</span>
        <select :value="props.periodMs" @change="emit('update:period', Number($event.target.value))">
          <option v-for="p in periods" :key="p.value" :value="p.value">{{ t(p.labelKey) }}</option>
        </select>
      </label>
      <label class="chart-toolbar__field">
        <span class="chart-toolbar__label">{{ t('home.toolbar.refresh') }}</span>
        <select :value="props.intervalMs" @change="emit('update:interval', Number($event.target.value))">
          <option v-for="i in intervals" :key="i.value" :value="i.value">{{ t(i.labelKey) }}</option>
        </select>
      </label>
    </div>
    <span class="chart-toolbar__divider" aria-hidden="true"></span>
    <div class="chart-toolbar__group">
      <label class="chart-toolbar__field">
        <span class="chart-toolbar__label">{{ t('home.toolbar.height') }}</span>
        <select :value="props.size" @change="emit('update:size', $event.target.value)">
          <option v-for="s in sizes" :key="s.value" :value="s.value">{{ t(s.labelKey) }}</option>
        </select>
      </label>
      <button
        class="chart-toolbar__valign"
        :class="{ 'is-active': props.vAlign === 2 }"
        :title="props.vAlign === 1 ? t('home.scale.fromZero') : t('home.scale.minMax')"
        @click="emit('update:valign', props.vAlign === 1 ? 2 : 1)"
      >
        <svg
          v-if="props.vAlign === 1"
          viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        >
          <line x1="3" y1="21" x2="21" y2="21"></line>
          <path d="M6 17l4-5 4 3 4-7"></path>
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
        >
          <path d="M12 3v18"></path>
          <path d="M8 7l4-4 4 4"></path>
          <path d="M8 17l4 4 4-4"></path>
        </svg>
      </button>
    </div>
  </div>
</template>