<script setup>
import { computed } from 'vue'
import JsonValueNode from '../Service/Device/Events/JsonValueNode.vue'
import ServicePath from '../ServicePath.vue'
import './console-shares-card.css'

// «Онлайн данные» консоли: последние shares каждого устройства с активным
// render-каналом, сгруппированные по сервису.
const props = defineProps({
  shares: { type: Object, required: true },
})

const groups = computed(() =>
  Object.entries(props.shares || {})
    .map(([service, devices]) => ({
      service,
      devices: Object.entries(devices || {}).map(([device, data]) => ({ device, data })),
    }))
    .filter((g) => g.devices.length)
)
</script>

<template>
  <div class="console-shares">
    <div v-for="g in groups" :key="g.service" class="console-shares__group">
      <div class="console-shares__path"><ServicePath :sid="g.service" :devices-only="true" /></div>
      <div v-for="d in g.devices" :key="d.device" class="console-shares__dev">
        <div class="console-shares__dev-path">
          <span class="console-shares__did">{{ d.device }}</span>
        </div>
        <div class="console-shares__body">
          <JsonValueNode :value="d.data" :root="true" />
        </div>
      </div>
    </div>
  </div>
</template>
