<script setup>
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { DashboardState } from '../../../stores/dashboard-state.js'
import { DashboardShares } from '../../../stores/dashboard-shares.js'
import DashboardEmpty from './DashboardEmpty.vue'
import DashboardProblems from './DashboardProblems.vue'
import DashboardDeviceBlock from './DashboardDeviceBlock.vue'
import './service-dashboard-panel.css'

// Раздел «Дашборд»: тонкий композитор. DashboardState грузит и квалифицирует
// файл дашборда (ветвление ТОЛЬКО от status: empty/invalid/ready/error);
// при ready заводится DashboardShares (attach → join по id блоков) и блоки
// раздаются дочерним виджетам; dispose при смене сервиса и unmount. Гашение
// блока — по зеркалам ServiceView: сервис остановлен или устройства нет в
// текущей структуре (удалённое) — блок гаснет.
const props = defineProps({
  sid: { type: String, required: true },
  command: { type: Function, required: true },
  devices: { type: Array, default: () => [] },
  run: { type: Boolean, default: false }
})

const { t } = useI18n()

const dashboard = new DashboardState()
const shares = shallowRef(null)
const loading = ref(false)

const blocks = computed(() => {
  const d = dashboard.state.dashboard
  const list = d && Array.isArray(d.devices) ? d.devices : []
  return list.filter((b) => b && typeof b.id === 'string' && b.id)
})

const dashboardTitle = computed(() => {
  const d = dashboard.state.dashboard
  return d && typeof d.title === 'string' && d.title ? d.title : ''
})

const knownDeviceIds = computed(() => new Set((props.devices || []).map((d) => d && d.id)))

function isDimmed(block) {
  return !props.run || !knownDeviceIds.value.has(block.id)
}

async function ensureShares() {
  if (shares.value) return
  const s = new DashboardShares(props.sid)
  s.attach()
  shares.value = s
  await s.join(blocks.value.map((b) => b.id))
}

async function load({ reload = false } = {}) {
  loading.value = true
  if (reload) {
    if (shares.value) await shares.value.dispose()
    shares.value = null
    await dashboard.reload(props.sid)
  } else {
    await dashboard.load(props.sid)
  }
  if (dashboard.state.status === 'ready') await ensureShares()
  loading.value = false
}

function refresh() {
  return load({ reload: true })
}

// Смена сервиса внутри той же сессии: снимаем подписки старого сервиса и грузим заново.
watch(
  () => props.sid,
  async () => {
    if (shares.value) {
      await shares.value.dispose()
      shares.value = null
    }
    await load()
  }
)

onMounted(() => load())

onBeforeUnmount(() => {
  if (shares.value) shares.value.dispose()
})
</script>

<template>
  <div class="dash-panel">
    <header class="dash-panel__head">
      <h1 class="dash-panel__title">{{ t('svc.dashboard') }}</h1>
      <span v-if="dashboardTitle" class="dash-panel__subtitle">{{ dashboardTitle }}</span>
      <span class="dash-panel__spacer" />
      <button
        type="button"
        class="dash-panel__btn"
        :title="t('svc.ai.refresh')"
        :disabled="loading"
        @click="refresh"
      >
        <Icon name="refresh" :size="14" />
      </button>
    </header>

    <p v-if="dashboard.state.status === 'error'" class="dash-panel__error notice">
      {{ dashboard.state.error }}
      <button type="button" class="dash-panel__retry" :disabled="loading" @click="refresh">
        {{ t('svc.dash.retry') }}
      </button>
    </p>

    <DashboardEmpty
      v-else-if="!loading && dashboard.state.status === 'empty'"
      :path="dashboard.state.dashboardPath"
    />

    <DashboardProblems
      v-else-if="dashboard.state.status === 'invalid'"
      :problems="dashboard.state.problems"
      :warnings="dashboard.state.warnings"
    />

    <template v-else-if="dashboard.state.status === 'ready'">
      <DashboardProblems :problems="[]" :warnings="dashboard.state.warnings" />
      <div class="dash-panel__grid">
        <DashboardDeviceBlock
          v-for="b in blocks"
          :key="b.id"
          :block="b"
          :sid="sid"
          :shares="shares"
          :dimmed="isDimmed(b)"
          :command="command"
        />
      </div>
    </template>
  </div>
</template>