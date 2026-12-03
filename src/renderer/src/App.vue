<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from './composables/useI18n.js'
import SettingsModal from './components/Settings/SettingsModal.vue'
import Icon from './components/Icon.vue'
import { BridgeEndpoint } from './bridge/bridge-endpoint.js'
import { bridgeStatus } from './bridge/bridge-status.js'
import logo from './assets/vrack2.svg'
import './styles/app.css'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
// UI живёт только пока есть мост к sidecar: без него панели остались бы
// пустыми, и честнее показать, что backend не отвечает.
const bridgeUp = ref(false)
let unwatchBridge = null
onMounted(() => {
  unwatchBridge = bridgeStatus.watch((up) => (bridgeUp.value = up))
})
onBeforeUnmount(() => {
  if (unwatchBridge) unwatchBridge()
})
const showSettings = ref(false)

// Стораж сессии: имя текущего маршрута на вложенных вкладках сервиса не
// начинается с 'session' (service-info, service-device-…) — смотрим на всю
// цепочку matched, иначе кнопка возврата к подключениям исчезает внутри сервиса.
const isSessionRoute = computed(() => route.matched.some((r) => r.name?.startsWith('session')))

// Заглушка «моста» говорит, ЧЕГО именно не хватает: адрес не был вложен
// оболочкой (sidecar не поднялся), адрес есть, но сокет не открылся (его
// отклонили или sidecar умер), или оболочки нет вовсе (браузер без ?bridge).
const endpoint = BridgeEndpoint.resolve()
const fallbackText = computed(() => {
  if (endpoint.injected && !endpoint.available) return t('app.fallbackDown')
  if (endpoint.available) return t('app.fallbackRejected', { url: endpoint.url })
  return t('app.fallback')
})
</script>

<template>
  <div class="app">
    <header class="topbar" data-tauri-drag-region="deep">
      <div class="topbar__brand">
        <img class="topbar__logo" :src="logo" alt="VRack2" />
        <span class="topbar__title">VRack2 Manager</span>
        <!-- Слот статуса сессии: содержимое — SessionNav (Teleport), виден
             только на маршрутах сессии. -->
        <span id="topbar-status-slot" class="topbar__status-slot"></span>
      </div>
      <!-- Слот секций сессии: сама панель — виджет SessionTopNav (Teleport),
           видна только на маршрутах сессии. -->
      <span id="topbar-sections-slot" class="topbar__sections-slot"></span>
      <div class="topbar__actions">
        <button v-if="isSessionRoute" class="topbar__back" :title="t('nav.back')" @click="router.push('/')">
          <Icon name="link" :size="18" />
        </button>
        <!-- Слот кнопки консоли: сама кнопка — виджет ConsolePanel (Teleport),
             она знает про пины и состояние панели. -->
        <span id="topbar-console-slot" class="topbar__console-slot"></span>
        <button class="topbar__settings" :title="t('app.settings')" @click="showSettings = true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
        </button>
      </div>
    </header>
    <main class="content">
      <router-view v-if="bridgeUp" />
      <div v-else class="fallback">{{ fallbackText }}</div>
    </main>

    <SettingsModal v-if="showSettings" @close="showSettings = false" />
  </div>
</template>

