<script setup>
import { computed } from 'vue'
import LevelBadge from './LevelBadge.vue'
import { useI18n } from '../../composables/useI18n.js'

const { t } = useI18n()
const props = defineProps({
  keys: { type: Array, default: () => [] },
  selectedId: { type: [String, Number], default: null }
})
const emit = defineEmits(['select', 'add'])

// Группировка по уровню доступа (L1/L2/L3), как в референсе.
const groups = computed(() => {
  const byLevel = {}
  for (const k of props.keys) {
    const lv = k.level || 1
    if (!byLevel[lv]) byLevel[lv] = []
    byLevel[lv].push(k)
  }
  return Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b)
    .map((level) => ({ level, items: byLevel[level] }))
})
</script>

<template>
  <section class="key-list">
    <div class="key-list__head">
      <h2 class="key-list__title">{{ t('keys.title') }}</h2>
      <button class="btn primary sm" @click="emit('add')">{{ t('keys.add') }}</button>
    </div>

    <p v-if="!keys.length" class="key-list__empty">{{ t('keys.empty') }}</p>

    <div v-for="g in groups" :key="g.level" class="key-list__group">
      <div class="key-list__group-title">
        <LevelBadge :level="g.level" />
        <span class="list-count">{{ g.items.length }}</span>
      </div>
      <ul class="key-list__items">
        <li
          v-for="k in g.items"
          :key="k.id"
          class="key-list__item list-item"
          :class="{ active: k.id === selectedId }"
          @click="emit('select', k)"
        >
          <span class="key-list__name">{{ k.name }}</span>
          <span class="key-list__kid">{{ k.key }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>