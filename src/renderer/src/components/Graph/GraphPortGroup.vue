<script setup>
/* eslint-disable no-undef */
import { computed } from 'vue';
import GraphPort from './GraphPort.vue';
import './graph-port-group.css';

const props = defineProps({
  group: { type: Object, required: true },
  unit: { type: Number, required: true },
  compact: { type: Boolean, default: false },
});

// Input group titles hug the left edge, output group titles hug the right
// edge — mirroring where each side's connection dots sit.
const alignStyle = computed(() =>
  props.group.ports[0]?.direction === 'output'
    ? { justifyContent: 'flex-end' }
    : { justifyContent: 'flex-start' },
);
</script>

<template>
  <div
    v-if="!compact"
    class="graph-group-title"
    :style="{
      left: group.colX * unit + 'px',
      top: group.row * unit + 'px',
      width: group.colWidth * unit + 'px',
      height: unit + 'px',
      ...alignStyle,
    }"
  >
    {{ group.title }}
  </div>
  <GraphPort v-for="p in group.ports" :key="p.key" :port="p" :group="group" :unit="unit" />
</template>
