<script setup>
import { onMounted, shallowRef } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import './settings-mcp.css'

// Настройки встроенного MCP-сервера: порт, интерфейс привязки и Bearer-токен.
// Значения живут в main (mcp.json); если сервер запущен, main перезапустит
// его с новыми параметрами. Флаг enabled (вкл/выкл) — на странице «MCP сервер».
const { t } = useI18n()

const port = shallowRef('4405')
const host = shallowRef('127.0.0.1')
const token = shallowRef('')
const enabled = shallowRef(false)
const running = shallowRef(false)
const statusText = shallowRef('')
const error = shallowRef('')

onMounted(async () => {
  const api = window.v2 && window.v2.mcp
  if (!api) return
  const [s, st] = await Promise.all([api.settings(), api.status()])
  if (s && s.ok) {
    enabled.value = s.data.enabled
    port.value = String(s.data.port)
    host.value = s.data.host
    token.value = s.data.token
  }
  if (st && st.ok) running.value = st.data.running
})

async function save() {
  error.value = ''
  const api = window.v2 && window.v2.mcp
  if (!api) return
  statusText.value = ''
  // enabled сохраняется как есть — эта вкладка меняет только транспорт,
  // вкл/выкл — на странице «MCP сервер».
  const res = await api.saveSettings({ enabled: enabled.value, port: Number(port.value), host: host.value.trim(), token: token.value })
  if (!res || !res.ok) {
    error.value = (res && res.error) || t('settings.mcp.saveError')
    return
  }
  statusText.value = t('settings.mcp.saved')
  running.value = res.data.running
}
</script>

<template>
  <div class="settings-mcp">
    <h3 class="settings__section-title">{{ t('settings.mcp.section') }}</h3>
    <p class="settings-mcp__hint">{{ t('settings.mcp.hint') }}</p>

    <label class="settings-mcp__field">
      <span>{{ t('settings.mcp.port') }}</span>
      <input v-model="port" type="number" min="1" max="65535" />
    </label>
    <label class="settings-mcp__field">
      <span>{{ t('settings.mcp.host') }}</span>
      <input v-model="host" type="text" placeholder="127.0.0.1" />
    </label>
    <label class="settings-mcp__field">
      <span>{{ t('settings.mcp.token') }}</span>
      <input v-model="token" type="password" autocomplete="off" placeholder="" />
    </label>
    <p class="settings-mcp__hint">{{ t('settings.mcp.tokenHint') }}</p>

    <div class="settings-mcp__actions">
      <button type="button" class="settings-mcp__save" @click="save">{{ t('settings.mcp.save') }}</button>
      <span v-if="statusText" class="settings-mcp__ok">{{ statusText }}</span>
      <span v-if="error" class="settings-mcp__err">{{ error }}</span>
    </div>
    <p v-if="running" class="settings-mcp__hint">{{ t('settings.mcp.willRestart') }}</p>
  </div>
</template>
