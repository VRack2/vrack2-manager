<script setup>
import { shallowRef } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import './device-metric-select-card.css'

// Список метрик устройства с чекбоксами выбора (имя + описание из structure).
// «Добавить в консоль» (canPin) крепит текущий выбранный набор; активна,
// когда отмечена хотя бы одна метрика.
const props = defineProps({
  metrics: { type: Object, required: true },
  selected: { type: Array, default: () => [] },
  canPin: { type: Boolean, default: false },
})
defineEmits(['toggle', 'pin'])

const { t } = useI18n()

const pinned = shallowRef(false)
function pin() {
  pinned.value = true
  setTimeout(() => {
    pinned.value = false
  }, 1200)
}
</script>

<template>
  <section class="metric-select card">
    <h3 class="metric-select__title">{{ t('svc.metricSelectTitle') }}</h3>
    <ul class="metric-select__items">
      <li v-for="(m, name) in metrics" :key="'met-' + name">
        <label class="metric-select__row" :for="'met-in-' + name">
          <input
            :id="'met-in-' + name"
            class="metric-select__check"
            type="checkbox"
            :checked="selected.includes(name)"
            @change="$emit('toggle', name)"
          />
          <span class="metric-select__text">
            <span class="metric-select__name">{{ name }}</span>
            <span v-if="m && m.description" class="metric-select__desc">{{ m.description }}</span>
          </span>
        </label>
      </li>
    </ul>
    <button
      v-if="canPin"
      type="button"
      class="metric-select__pin"
      :class="{ pinned }"
      :disabled="!selected.length"
      @click="pin(); $emit('pin')"
    >
      {{ pinned ? t('svc.actPinned') : t('svc.metricPin') }}
    </button>
    <p v-if="!Object.keys(metrics).length" class="metric-select__empty">{{ t('svc.metricNone') }}</p>
  </section>
</template>
