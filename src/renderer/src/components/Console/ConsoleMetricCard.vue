<script setup>
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import ServicePath from '../ServicePath.vue'
import MetricsChartDeck from '../Chart/MetricsChartDeck.vue'
import '../../styles/unpin-button.css'
import './console-metric-card.css'

// Карточка прикреплённого набора метрик в консоли: один пин = один линейный
// график именно с этим набором. Кнопка «Открепить» слева в хедере, перед
// путём устройства; после пути перечислены прикреплённые метрики.
defineProps({
  pin: { type: Object, required: true },
  command: { type: Function, required: true },
})
defineEmits(['remove'])

const { t } = useI18n()
</script>

<template>
  <section class="console-metric">
    <header class="console-metric__head">
      <button type="button" class="unpin-btn" :title="t('console.unpin')" @click="$emit('remove')">
        <Icon name="close" :size="14" />
      </button>
      <span class="console-metric__path">
        <ServicePath :sid="pin.service" :device-id="pin.device" /><span
          class="console-metric__metrics"
          >: {{ pin.metrics.join(', ') }}</span
        >
      </span>
    </header>
    <div class="console-metric__deck">
      <MetricsChartDeck :command="command" :service="pin.service" :device="pin.device" :metrics="pin.metrics" />
    </div>
  </section>
</template>
