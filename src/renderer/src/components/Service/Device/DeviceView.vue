<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from '../../../composables/useI18n.js'
import './device-view.css'

// Страница устройства сервиса: заголовок services.<sid>.devices.<id>, вкладки
// («Информация», «Схема», «Порты», «Метрики», «События & Данные», «Экшены») и
// содержимое активной вкладки. Вкладки — вложенные маршруты (service-device-*),
// поэтому Ctrl+R восстанавливает открытую вкладку. «Экшены» и «Метрики» видны
// только при наличии actions/metrics, «Порты» — при наличии выходов (табы
// сейчас скрыты — деревом слева).
const props = defineProps({
  sid: { type: String, required: true },
  device: { type: Object, required: true },
  command: { type: Function, required: true },
  structure: { type: Object, default: () => ({}) }
})

const route = useRoute()
const router = useRouter()
const { t } = useI18n()

// Таб «Экшены» показывается только если у устройства есть actions в структуре,
// «Метрики» — только при непустых metrics.
const hasActions = computed(() => {
  const dev = (props.structure ?? {})[props.device.id]
  return Boolean(dev && dev.actions && Object.keys(dev.actions).length)
})

const hasMetrics = computed(() => {
  const dev = (props.structure ?? {})[props.device.id]
  return Boolean(dev && dev.metrics && Object.keys(dev.metrics).length)
})

// Таб «Порты» — только у устройств с выходами (захватывать нечего — вкладки нет).
const hasOutputs = computed(() => {
  const dev = (props.structure ?? {})[props.device.id]
  const ports = dev && Array.isArray(dev.ports) ? dev.ports : []
  return ports.some((p) => p && p.direct === 'output' && p.port)
})

const tabs = computed(() =>
  [
    { key: 'info', routeName: 'service-device-info', labelKey: 'svc.information' },
    { key: 'scheme', routeName: 'service-device-scheme', labelKey: 'svc.deviceScheme' },
    { key: 'ports', routeName: 'service-device-ports', labelKey: 'svc.devicePorts', show: hasOutputs.value },
    { key: 'metrics', routeName: 'service-device-metrics', labelKey: 'svc.deviceMetrics', show: hasMetrics.value },
    { key: 'events', routeName: 'service-device-events', labelKey: 'svc.deviceEvents' },
    { key: 'actions', routeName: 'service-device-actions', labelKey: 'svc.deviceActions', show: hasActions.value }
  ].filter((tb) => tb.show !== false)
)

const activeTab = computed(() => route.name)

function openTab(tb) {
  router.push({
    name: tb.routeName,
    params: { id: route.params.id, sid: props.sid, did: props.device.id }
  })
}

function panelProps(r) {
  if (r.name === 'service-device-scheme') return { structure: props.structure, deviceId: props.device.id }
  if (r.name === 'service-device-info') return { command: props.command, device: props.device }
  if (r.name === 'service-device-events') return { sid: props.sid, deviceId: props.device.id }
  if (r.name === 'service-device-ports') return { sid: props.sid, deviceId: props.device.id, structure: props.structure }
  if (r.name === 'service-device-actions' || r.name === 'service-device-metrics')
    return { sid: props.sid, deviceId: props.device.id, structure: props.structure, command: props.command }
  return {}
}
</script>

<template>
  <div class="svc-dev">
    <header class="svc-dev__head">
      <h2 class="svc-dev__title">
        <span class="svc-dev__path">{{ 'services' }}</span
        ><span class="svc-dev__sid">.{{ sid }}</span
        ><span class="svc-dev__path">.devices</span
        ><span class="svc-dev__id">.{{ device.id }}</span>
      </h2>
    </header>

    <nav class="svc-dev__tabs">
      <button
        v-for="tb in tabs"
        :key="tb.key"
        type="button"
        class="svc-dev__tab"
        :class="{ active: activeTab === tb.routeName }"
        @click="openTab(tb)"
      >
        {{ t(tb.labelKey) }}
      </button>
    </nav>

    <router-view v-slot="{ Component, route: r }">
      <component :is="Component" :key="r.name" v-bind="panelProps(r)" />
    </router-view>
  </div>
</template>
