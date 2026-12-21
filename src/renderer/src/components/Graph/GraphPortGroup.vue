<script setup>
/* eslint-disable no-undef */
import { computed } from 'vue';
import GraphPort from './GraphPort.vue';
import { objectPortColor } from '../../graph/object-colors.js';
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

// Every group renders ONE backing region behind its port rows — resource
// groups (publish/resolve) with their role tint, normal groups with the
// current row color. Individual row boxes are gone.
const regionBg = computed(() => objectPortColor(props.group.key) ?? '#1b1c20');
const regionStyle = computed(() => {
  const ports = props.group.ports;
  if (!ports.length) return null;
  const first = ports[0];
  const last = ports[ports.length - 1];
  return {
    left: props.group.colX * props.unit + 'px',
    top: first.rowTop * props.unit + 'px',
    width: props.group.colWidth * props.unit + 'px',
    height: (last.rowTop + last.rowHeight - first.rowTop) * props.unit + 'px',
    background: regionBg.value,
  };
});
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
  <div v-if="regionStyle" class="graph-group-region" :style="regionStyle"></div>
  <GraphPort v-for="p in group.ports" :key="p.key" :port="p" :group="group" :unit="unit" />
</template>
