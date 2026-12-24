<script setup>
import { computed } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import ServiceControls from './ServiceControls.vue'
import './service-panel.css'

// Средняя панель сервиса: название+id, «Управление», разделы-меню, «Устройства».
const props = defineProps({
  serviceName: { type: String, required: true },
  serviceId: { type: String, required: true },
  run: { type: Boolean, default: false },
  errors: { type: Number, default: 0 },
  busy: { type: Boolean, default: false },
  devices: { type: Array, default: () => [] },
  selected: { type: String, default: null },
  section: { type: String, default: 'svc.information' },
  // Развернутые устройства дерева (id) и активная дочерняя вкладка выбранного.
  expanded: { type: Array, default: () => [] },
  deviceTab: { type: String, default: null },
  // Строка фильтра устройств (список в devices уже отфильтрован родителем).
  filter: { type: String, default: '' }
})
const emit = defineEmits([
  'check',
  'start',
  'stop',
  'restart',
  'clear',
  'update:filter',
  'open-device-tab',
  'toggle-expand',
  'expand-all',
  'collapse-all',
  'section'
])

const { t } = useI18n()

// Клик по уже раскрытому устройству сворачивает его (как папки в списке
// сервисов), по закрытому — раскрывает и открывает вкладку «Информация».
function onDeviceClick(d) {
  if (props.expanded.includes(d.id)) emit('toggle-expand', d.id)
  else emit('open-device-tab', d, 'info')
}

// Разделы сервиса: «Информация», «Ошибки», «Журнал» и «AI Проверки» доступны
// всегда — журнал унифицирован на уровне платформы (команды мастера, история
// читается и на остановленном сервисе). «Дашборд» тоже читается командой
// мастера, но прячется из меню на остановленном сервисе (как секция устройств)
// — исключение: пользователь уже на странице дашборда, тогда пункт остаётся
// видимым и активным, страница продолжает работать. «Структура Сервиса» и
// «API Сервиса» — только пока сервис запущен (внутренний API регистрируется
// на старте контейнера).
const sections = computed(() =>
  [
    { key: 'svc.information', icon: 'info', enabled: true },
    { key: 'svc.errors', icon: 'file', count: true, enabled: true },
    { key: 'svc.journal', icon: 'journal', enabled: true },
    { key: 'svc.aiverify', icon: 'warning', enabled: true },
    { key: 'svc.dashboard', icon: 'activity', enabled: true },
    { key: 'svc.serviceStructure', icon: 'structure', enabled: props.run },
    { key: 'svc.serviceApi', icon: 'plug', enabled: props.run }
  ].filter((s) => s.key !== 'svc.dashboard' || props.run || props.section === 'svc.dashboard')
)

function sizeOf(v) {
  if (!v) return 0
  return typeof v === 'object' ? Object.keys(v).length : v
}

// Дочерние вкладки устройства в дереве — разделы страницы устройства, кроме
// «Информации»: клик по строке устройства уже ведёт в неё. «Метрики» и «Экшены» —
// только при непустых metrics/actions, «Порты» — только при наличии выходов
// (как в табах DeviceView). Ключи соответствуют дочерним маршрутам
// service-device-<key>.
function deviceSubtabs(d) {
  const tabs = [{ key: 'scheme', labelKey: 'svc.deviceScheme', icon: 'structure' }]
  const hasOutputs = (d.ports ?? []).some((p) => p && p.direct === 'output' && p.port)
  if (hasOutputs) tabs.push({ key: 'ports', labelKey: 'svc.devicePorts', icon: 'plug' })
  if (sizeOf(d.metrics)) tabs.push({ key: 'metrics', labelKey: 'svc.deviceMetrics', icon: 'activity' })
  tabs.push({ key: 'events', labelKey: 'svc.deviceEvents', icon: 'journal' })
  if (sizeOf(d.actions)) tabs.push({ key: 'actions', labelKey: 'svc.deviceActions', icon: 'settings' })
  return tabs
}
</script>

<template>
  <div class="svc-panel">
    <header class="svc-panel__head">
      <h1 class="svc-panel__title" :title="serviceName">{{ serviceName }}</h1>
      <div class="svc-panel__id">{{ serviceId }}</div>
    </header>

    <section class="svc-panel__section">
      <ServiceControls
        :run="run"
        :errors="errors"
        :busy="busy"
        @check="$emit('check')"
        @start="$emit('start')"
        @stop="$emit('stop')"
        @restart="$emit('restart')"
        @clear="$emit('clear')"
      />
    </section>

    <section class="svc-panel__section">
      <ul class="svc-panel__menu">
        <li v-for="s in sections" :key="s.key">
          <button
            type="button"
            class="sess-nav__item svc-panel__menu-item"
            :class="{ active: s.key === section, disabled: !s.enabled }"
            :disabled="!s.enabled"
            @click="s.enabled && emit('section', s.key)"
          >
            <span class="sess-nav__icon"><Icon :name="s.icon" :size="18" /></span>
            <span class="svc-panel__menu-label">{{ t(s.key) }}</span>
            <span v-if="s.count" class="svc-panel__menu-count">{{ errors }}</span>
          </button>
        </li>
      </ul>
    </section>

    <section v-if="run" class="svc-panel__section">
      <!-- Поиск + кнопки дерева в одной панели, как в списке сервисов. -->
      <div v-if="devices.length || filter" class="svc-panel__filter-bar">
        <input
          class="svc-panel__filter"
          type="search"
          :value="filter"
          :placeholder="t('svc.deviceFilter')"
          @input="emit('update:filter', $event.target.value)"
        />
        <div v-if="devices.length" class="svc-panel__tree-actions">
          <button type="button" class="svc-panel__list-btn" :title="t('svc.expandAll')" @click="emit('expand-all')">
            <Icon name="plus" :size="15" />
          </button>
          <button type="button" class="svc-panel__list-btn" :title="t('svc.collapseAll')" @click="emit('collapse-all')">
            <Icon name="minus" :size="15" />
          </button>
        </div>
      </div>
      <p v-if="!devices.length && filter" class="svc-panel__empty">{{ t('svc.deviceNoMatch') }}</p>
      <p v-else-if="!devices.length" class="svc-panel__empty">{{ t('svc.noDevices') }}</p>
      <ul v-else class="svc-panel__devices">
        <li v-for="d in devices" :key="d.id">
          <div class="svc-panel__device-row">
            <button
              type="button"
              class="svc-panel__caret"
              :class="{ open: expanded.includes(d.id) }"
              :aria-expanded="String(expanded.includes(d.id))"
              :aria-label="d.id"
              @click.stop="emit('toggle-expand', d.id)"
            >
              <Icon name="chevron" :size="14" />
            </button>
            <button
              type="button"
              class="svc-panel__device"
              :class="{ active: selected === d.id }"
              @click="onDeviceClick(d)"
            >
              <span class="svc-panel__device-text">
                <span class="svc-panel__device-id">{{ d.id }}</span>
                <span v-if="d.type" class="svc-panel__device-type">{{ d.type }}</span>
              </span>
              <span
                v-if="sizeOf(d.metrics)"
                class="svc-panel__badge svc-panel__badge--metrics"
                :title="t('svc.badgeMetrics')"
                >m</span
              >
              <span
                v-if="sizeOf(d.actions)"
                class="svc-panel__badge svc-panel__badge--actions"
                :title="t('svc.badgeActions')"
                >a</span
              >
            </button>
          </div>
          <ul v-if="expanded.includes(d.id)" class="svc-panel__subtabs">
            <li v-for="st in deviceSubtabs(d)" :key="st.key">
              <button
                type="button"
                class="svc-panel__subtab"
                :class="{ active: selected === d.id && deviceTab === st.key }"
                @click="emit('open-device-tab', d, st.key)"
              >
                <span class="svc-panel__subtab-icon"><Icon :name="st.icon" :size="14" /></span>
                <span>{{ t(st.labelKey) }}</span>
              </button>
            </li>
          </ul>
        </li>
      </ul>
    </section>
  </div>
</template>
