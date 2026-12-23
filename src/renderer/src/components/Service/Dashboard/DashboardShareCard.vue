<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import './dashboard-share-card.css'

// Карточка одного live-share: метка (label||path, решает родитель) и значение.
// Отсутствующий путь или молчащий канал — «Нет данных», не ошибка.
const props = defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number, Boolean, Object, Array], default: null }
})

const { t } = useI18n()

// Простое форматирование: числа округляются до 3 знаков, остальное — как есть.
function formatValue(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : String(v)
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'string') return v
  try {
    return JSON.stringify(v)
  } catch (e) {
    return String(v)
  }
}

const text = computed(() => formatValue(props.value))
const missing = computed(() => text.value === null)
</script>

<template>
  <div class="dash-share card" :class="{ 'dash-share--missing': missing }">
    <div class="dash-share__label">{{ label }}</div>
    <div class="dash-share__value">{{ missing ? t('svc.dash.noData') : text }}</div>
  </div>
</template>