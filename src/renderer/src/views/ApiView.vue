<script setup>
import { inject, ref, onMounted } from 'vue'
import CommandList from '../components/Api/CommandList.vue'
import CommandDetail from '../components/Api/CommandDetail.vue'
import { useI18n } from '../composables/useI18n.js'
import '../styles/api.css'

const session = inject('session')
const { t } = useI18n()
const commands = ref([])
const selected = ref(null)
const error = ref('')

async function load() {
  const res = await session.command('commandsList', {})
  if (res.ok) {
    const raw = res.data
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    commands.value = Object.entries(obj).map(([name, c]) => ({
      ...(c || {}),
      command: (c && c.command) || name
    }))
    if (selected.value) {
      const still = commands.value.find((c) => c.command === selected.value.command)
      selected.value = still || commands.value[0] || null
    } else if (commands.value.length) {
      selected.value = commands.value[0]
    }
  } else {
    error.value = res.error || t('api.loadError')
  }
}

function select(c) {
  selected.value = c
}

onMounted(load)
</script>

<template>
  <div class="api-view">
    <div class="api-view__middle">
      <CommandList
        :commands="commands"
        :selected-name="selected && selected.command"
        @select="select"
      />
    </div>
    <div class="api-view__right">
      <CommandDetail v-if="selected" :item="selected" />
      <div v-else class="api-view__empty">{{ t('api.select') }}</div>
    </div>
    <p v-if="error" class="view-error">{{ error }}</p>
  </div>
</template>
