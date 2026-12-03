<script setup>
import { computed, inject, onMounted, onBeforeUnmount, shallowRef } from 'vue'
import { McpStore } from '../stores/mcp-store.js'
import McpStatus from '../components/Mcp/McpStatus.vue'
import McpJournal from '../components/Mcp/McpJournal.vue'
import '../styles/mcp.css'

// Страница «MCP сервер»: включение/выключение встроенного MCP-сервера и журнал
// обмена. Сервер отдаёт command API текущей сессии (текущий ключ и подключение),
// поэтому без открытой сессии инструменты вернут ошибку — это подсвечено.
const session = inject('session')
const store = shallowRef(null)
const busy = shallowRef(false)

onMounted(() => {
  const s = new McpStore()
  s.attach()
  store.value = s
  s.load()
})
onBeforeUnmount(() => store.value?.detach())

const state = computed(() => store.value?.state ?? { status: { running: false, endpoint: '', host: '127.0.0.1', port: 4405, error: null }, settings: { enabled: false, token: '' }, journal: [] })
const sessionConnected = computed(() => session?.state?.status === 'connected')

async function toggle(on) {
  if (!store.value) return
  busy.value = true
  await store.value.setEnabled(on)
  busy.value = false
}
async function clear() {
  await store.value?.clearJournal()
}
</script>

<template>
  <div class="mcp-view">
    <McpStatus
      :status="state.status"
      :settings="state.settings"
      :busy="busy"
      :session-connected="sessionConnected"
      @toggle="toggle"
    />
    <McpJournal :entries="state.journal" @clear="clear" />
  </div>
</template>
