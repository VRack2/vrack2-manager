<script setup>
import { computed, ref, watch } from 'vue'
import JsonValueNode from './JsonValueNode.vue'
import ServicePath from '../ServicePath.vue'
import { eventTime } from '../../journal/event-time.js'
import './event-item.css'

// Единственный виджет строки события: шапка services.<sid>.devices.<did>.<target>:
// message, справа #id и время (или metaText вместо него — диапазон/×n сжатых
// повторов); клик по шапке — раскрытие payload деревом JsonValueNode. Используется
// лентой устройства, консолью, вкладками AI-улик и журналом. tone перекрашивает
// полоску канала (журнал несёт цвет своей палитры); event.id=null убирает #id.
const props = defineProps({
  event: { type: Object, required: true },
  service: { type: String, required: true },
  device: { type: String, required: true },
  expandAll: { type: Boolean, default: false },
  collapseAll: { type: Boolean, default: false },
  fullInfo: { type: Boolean, default: false },
  metaText: { type: String, default: '' },
  metaTitle: { type: String, default: '' },
  tone: { type: String, default: '' },
})

const open = ref(props.expandAll)
watch(() => props.expandAll, (v) => { if (v) open.value = true })
watch(() => props.collapseAll, (v) => { if (v) open.value = false })

const meta = computed(() => {
  if (props.metaText) return props.metaText
  const time = eventTime(props.event.timestamp)
  return props.event.id === null || props.event.id === undefined ? time : `#${props.event.id} ${time}`
})

const stripe = computed(() => (props.tone ? { '--ei-stripe': props.tone } : null))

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
  <li class="event-item" :class="'event-item--' + event.target" :style="stripe">
    <div class="event-item__head" @click="open = !open">
      <span class="event-item__path"><ServicePath :sid="service" :device-id="device" :target="event.target" />:</span>
      <span class="event-item__message" :title="event.message">{{ event.message }}</span>
      <span class="event-item__meta" :title="metaTitle">{{ meta }}</span>
    </div>
    <div v-if="open" class="event-item__trace">
      <JsonValueNode :value="payload" :root="true" />
    </div>
  </li>
</template>
