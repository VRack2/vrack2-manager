<script setup>
import { computed } from 'vue'
import GraphCanvas from '../../Graph/GraphCanvas.vue'
import { toLocalStructure } from '../../../graph/localStructure.js'
import './device-scheme-panel.css'

// Локальная схема подключения устройства: в центре само устройство (со всеми
// портами), слева — одна карточка-колонка с источниками его входов, справа —
// такая же карточка с целями его выходов; каждый сосед внутри колонки —
// группа портов с именем устройства. Карточки закреплены (без перетаскивания),
// раскладку строит адаптер, колонки — слоистый LR-раскладка GraphCanvas.
const props = defineProps({
  structure: { type: Object, required: true },
  deviceId: { type: String, required: true }
})

const local = computed(() => toLocalStructure(props.structure, props.deviceId))
</script>

<template>
  <div class="dev-scheme">
    <GraphCanvas :structure="local" :node-gap="0" :draggable="false" />
  </div>
</template>
