<script setup>
import { computed, ref, watch } from 'vue'
import JsonValueNode from './JsonValueNode.vue'
import ServicePath from '../../../ServicePath.vue'
import { eventTime } from '../../../../journal/event-time.js'
import './device-event-item.css'

// Строка ленты событий: шапка services.<sid>.devices.<did>.<target>: message,
// справа #id и время; клик по шапке — раскрытие payload (trace или всё событие).
const props = defineProps({
  event: { type: Object, required: true },
  service: { type: String, required: true },
  device: { type: String, required: true },
  expandAll: { type: Boolean, default: false },
  collapseAll: { type: Boolean, default: false },
  fullInfo: { type: Boolean, default: false },
})

const open = ref(props.expandAll)
watch(() => props.expandAll, (v) => { if (v) open.value = true })
watch(() => props.collapseAll, (v) => { if (v) open.value = false })

const payload = computed(() =>
  props.fullInfo
    ? {
        service: props.service,
        device: props.device,
        target: props.event.target,
        message: props.event.message,
        trace: props.event.trace,
        timestamp: props.event.timestamp,
      }
    : props.event.trace ?? { message: props.event.message },
)
</script>

<template>
  <li class="dev-event" :class="'dev-event--' + event.target">
    <div class="dev-event__head" @click="open = !open">
      <span class="dev-event__path"><ServicePath :sid="service" :device-id="device" :target="event.target" />:</span>
      <span class="dev-event__message">{{ event.message }}</span>
      <span class="dev-event__meta">#{{ event.id }} {{ eventTime(event.timestamp) }}</span>
    </div>
    <div v-if="open" class="dev-event__trace">
      <JsonValueNode :value="payload" :root="true" />
    </div>
  </li>
</template>
