<script setup>
import { ref } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import { eventTime } from '../../journal/event-time.js'
import './mcp-journal.css'

defineProps({
  entries: { type: Array, required: true },
})
const emit = defineEmits(['clear'])

const { t } = useI18n()
const expanded = ref(null)

function toggle(id) {
  expanded.value = expanded.value === id ? null : id
}
</script>

<template>
  <section class="mcp-journal card">
    <header class="mcp-journal__bar">
      <span class="mcp-journal__title">{{ t('mcp.journal') }}</span>
      <span class="mcp-journal__count">{{ entries.length }}</span>
      <button type="button" class="mcp-journal__clear" :title="t('mcp.clear')" :disabled="!entries.length" @click="emit('clear')">
        <Icon name="delete" :size="15" />
      </button>
    </header>

    <ul class="mcp-journal__list">
      <li
        v-for="e in entries"
        :key="e.id"
        class="mcp-journal__row"
        :class="{ 'is-error': !e.ok, 'is-open': expanded === e.id }"
        @click="toggle(e.id)"
      >
        <div class="mcp-journal__head">
          <span class="mcp-journal__tool">{{ e.tool }}</span>
          <span class="mcp-journal__status">{{ e.ok ? t('mcp.ok') : t('mcp.failed') }}</span>
          <span class="mcp-journal__time">{{ eventTime(e.time) }}</span>
          <span v-if="e.ms != null" class="mcp-journal__ms">{{ e.ms }} мс</span>
        </div>
        <div v-if="expanded === e.id" class="mcp-journal__body">
          <div v-if="e.args" class="mcp-journal__block">
            <div class="mcp-journal__label">{{ t('mcp.args') }}</div>
            <pre>{{ JSON.stringify(e.args, null, 2) }}</pre>
          </div>
          <div class="mcp-journal__block">
            <div class="mcp-journal__label">{{ e.ok ? t('mcp.result') : t('mcp.errorLine') }}</div>
            <pre>{{ e.summary }}</pre>
          </div>
        </div>
      </li>
    </ul>
    <p v-if="!entries.length" class="mcp-journal__empty">{{ t('mcp.journalEmpty') }}</p>
  </section>
</template>
