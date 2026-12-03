<script setup>
import { computed, inject, ref } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import ServicePath from '../../../ServicePath.vue'
import MetricsChartDeck from '../../../Chart/MetricsChartDeck.vue'
import DeviceMetricSelectCard from './DeviceMetricSelectCard.vue'
import './device-metrics-panel.css'

// Вкладка «Метрики»: слева выбор метрик устройства, справа — Дека графика
// (тулбар + линейный график, набор метрик передаётся выбором). Метрики берутся
// из structure[deviceId].metrics; данные — командой serviceDeviceMetric.
// «Добавить в консоль» крепит текущий набор метрик в ConsoleWidgets — в
// консоли появляется отдельный график именно с этим набором.
const props = defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, required: true },
  structure: { type: Object, default: () => ({}) },
  command: { type: Function, required: true },
})

const { t } = useI18n()
const consoleWidgets = inject('console', null)

const metrics = computed(() => {
  const dev = (props.structure ?? {})[props.deviceId]
  return dev && dev.metrics ? dev.metrics : {}
})

const selected = ref([])

function toggle(name) {
  selected.value = selected.value.includes(name)
    ? selected.value.filter((n) => n !== name)
    : [...selected.value, name]
}

function pin() {
  if (!consoleWidgets || !selected.value.length) return
  consoleWidgets.addMetrics(props.sid, props.deviceId, [...selected.value])
}
</script>

<template>
  <div class="dev-metrics">
    <div class="dev-metrics__left">
      <DeviceMetricSelectCard
        :metrics="metrics"
        :selected="selected"
        :can-pin="Boolean(consoleWidgets)"
        @toggle="toggle"
        @pin="pin"
      />
    </div>

    <div class="dev-metrics__right">
      <header class="dev-metrics__path">
        <ServicePath :sid="sid" :device-id="deviceId" />
      </header>

      <MetricsChartDeck :command="command" :service="sid" :device="deviceId" :metrics="selected" />
    </div>
  </div>
</template>
