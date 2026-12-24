<script setup>
import { computed, ref, shallowRef, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { MasonryColumns } from '../../../composables/masonry-columns.js'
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
//
// Раскладка блоков — «масонская»: N вертикальных колонок равной ширины,
// блоки распределяются MasonryColumns по суммарной высоте карточек
// (порядок сохраняется). Число колонок responsive (matchMedia: 1/2/3),
// ResizeObserver на карточках ловит изменение высоты при подгрузке данных —
// перераспределение коалесцируется в один rAF-кадр.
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

// Маппинг id устройства → тип (полный путь класса вида llm-proxy.LLMProvider)
// из проп-структуры устройств; тот же источник для гашения неизвестных блоков.
const deviceTypes = computed(() => {
  const map = new Map()
  for (const d of props.devices || []) {
    if (d && d.id) map.set(d.id, typeof d.type === 'string' ? d.type : '')
  }
  return map
})

function isDimmed(block) {
  return !props.run || !deviceTypes.value.has(block.id)
}

function deviceType(id) {
  return deviceTypes.value.get(id) || ''
}

/*
 * Масонская раскладка. Инстансы блоков собираются функциональными ref-ами по
 * id; высота — реальный offsetHeight DOM-карточки. При нулевой/неизвестной
 * высоте элемент считается нулевым — распределение всё равно сохраняется.
 * Первичная раскладка — синхронная (watch на blocks → applyLayout без rAF):
 * в occluded WKWebView кадры не идут, rAF-только оставил бы пустые колонки.
 * rAF-коалесация — только для ResizeObserver и смены числа колонок; дубль
 * rAF после синхронной раскладки дёшев (sameColumns).
 */
const blockRefs = new Map()
const masonry = new MasonryColumns((block) => {
  const instance = blockRefs.get(block.id)
  return instance && instance.$el ? instance.$el.offsetHeight || 0 : 0
})

const columnCount = ref(1)
const columns = ref([[]])

function setBlockRef(instance) {
  if (instance && instance.$props && instance.$props.block) {
    blockRefs.set(instance.$props.block.id, instance)
  }
}

function sameColumns(a, b) {
  if (!b || a.length !== b.length) return false
  return a.every((col, i) => col.length === b[i].length && col.every((x, j) => x === b[i][j]))
}

let relayoutRaf = 0
function scheduleRelayout() {
  if (relayoutRaf) return
  relayoutRaf = requestAnimationFrame(() => {
    relayoutRaf = 0
    applyLayout()
  })
}

function applyLayout() {
  const list = blocks.value
  const ids = new Set(list.map((b) => b.id))
  for (const id of blockRefs.keys()) if (!ids.has(id)) blockRefs.delete(id)
  const next = masonry.layout(list, columnCount.value)
  if (!sameColumns(columns.value, next)) columns.value = next
  observeBlocks()
}

/*
 * ResizeObserver ловит рост карточек после подгрузки метрик/shares.
 * Колбэк только планирует перераспределение (rAF) — синхронная перестановка
 * узлов внутри RO-колбэка зацикливает нотификации (паттерн JournalTimeline).
 */
let resizeObserver = null
const observedEls = new Set()

function observeBlocks() {
  if (typeof ResizeObserver !== 'function') return
  if (!resizeObserver) resizeObserver = new ResizeObserver(() => scheduleRelayout())
  const liveEls = new Set()
  for (const instance of blockRefs.values()) {
    const el = instance && instance.$el
    if (el) {
      liveEls.add(el)
      if (!observedEls.has(el)) {
        observedEls.add(el)
        resizeObserver.observe(el)
      }
    }
  }
  for (const el of observedEls) {
    if (!liveEls.has(el)) {
      resizeObserver.unobserve(el)
      observedEls.delete(el)
    }
  }
}

// Responsive число колонок: 1 (<640px), 2 (640–999), 3 (≥1000) — ширину
// колонок в CSS больше не управляет media-запросами, только скрипт.
let mqNarrow = null
let mqWide = null

function syncColumnCount() {
  const n = mqWide && mqWide.matches ? 3 : mqNarrow && mqNarrow.matches ? 2 : 1
  if (n !== columnCount.value) {
    columnCount.value = n
    scheduleRelayout()
  }
}

// Первичная раскладка — синхронно: rAF в скрытом/occluded вебвью не идёт,
// поэтому при изменении blocks применяем layout сразу (watch 'pre' — до
// рендера, без flash-of-empty).
watch(blocks, () => applyLayout())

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

onMounted(() => {
  if (typeof window.matchMedia === 'function') {
    mqNarrow = window.matchMedia('(min-width: 640px)')
    mqWide = window.matchMedia('(min-width: 1000px)')
    mqNarrow.addEventListener('change', syncColumnCount)
    mqWide.addEventListener('change', syncColumnCount)
  }
  syncColumnCount()
  load()
})

onBeforeUnmount(() => {
  if (shares.value) shares.value.dispose()
  if (relayoutRaf) cancelAnimationFrame(relayoutRaf)
  if (mqNarrow) mqNarrow.removeEventListener('change', syncColumnCount)
  if (mqWide) mqWide.removeEventListener('change', syncColumnCount)
  if (resizeObserver) resizeObserver.disconnect()
  resizeObserver = null
  observedEls.clear()
  blockRefs.clear()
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
      <div class="dash-panel__masonry">
        <div v-for="n in columnCount" :key="n" class="dash-panel__col">
          <DashboardDeviceBlock
            v-for="b in columns[n - 1]"
            :key="b.id"
            :ref="setBlockRef"
            :block="b"
            :sid="sid"
            :shares="shares"
            :dimmed="isDimmed(b)"
            :type="deviceType(b.id)"
            :weight="b.weight"
            :command="command"
          />
        </div>
      </div>
    </template>
  </div>
</template>