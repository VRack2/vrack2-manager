<script setup>
import { computed } from 'vue'
import LevelBadge from '../Keys/LevelBadge.vue'
import { useI18n } from '../../composables/useI18n.js'

const { t } = useI18n()
const props = defineProps({
  commands: { type: Array, default: () => [] },
  selectedName: { type: String, default: null },
  titleKey: { type: String, default: 'api.title' }
})
const emit = defineEmits(['select'])

// Группируем команды по владельцу (vrack2.Guard, vrack2.KeyManager, ...).
const groups = computed(() => {
  const by = {}
  const order = []
  for (const c of props.commands) {
    const g = (c && c.owner) || 'default'
    if (!by[g]) {
      by[g] = []
      order.push(g)
    }
    by[g].push(c)
  }
  return order.map((g) => ({ name: g, items: by[g] }))
})
</script>

<template>
  <div class="cmd-list">
    <div class="cmd-list__head">
      <h2 class="cmd-list__title">{{ t(titleKey) }}</h2>
    </div>
    <p v-if="!commands.length" class="cmd-list__empty">{{ t('api.empty') }}</p>
    <div v-for="g in groups" :key="g.name" class="cmd-list__group">
      <div class="cmd-list__group-title">
        {{ g.name }}
        <span class="list-count">{{ g.items.length }}</span>
      </div>
      <ul class="cmd-list__items">
        <li
          v-for="c in g.items"
          :key="c.command"
          class="cmd-list__item list-item"
          :class="{ active: c.command === selectedName }"
          @click="emit('select', c)"
        >
          <div class="cmd-list__item-main">
            <div class="cmd-list__item-name">
              <span class="cmd-icon"></span>
              <span class="cmd-list__name">{{ c.command }}</span>
            </div>
            <div class="cmd-list__short">{{ c.short }}</div>
          </div>
          <LevelBadge :level="c.level || 1" />
        </li>
      </ul>
    </div>
  </div>
</template>
