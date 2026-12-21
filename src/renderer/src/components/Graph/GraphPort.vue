<script setup>
/* eslint-disable no-undef */
import { computed } from 'vue';
import { objectPortColor } from '../../graph/object-colors.js';
import './graph-port.css';

const props = defineProps({
  port: { type: Object, required: true },
  group: { type: Object, required: true },
  unit: { type: Number, required: true },
});

const bg = computed(() =>
  props.port.type === 'resource' ? objectPortColor(props.group.key) : null,
);
</script>

<template>
  <div
    class="graph-port"
    :class="{
      'is-input': port.direction === 'input',
      'is-return': port.type === 'return',
      'is-object': group.key === 'publish' || group.key === 'resolve',
    }"
    :title="
      port.type === 'return'
        ? 'return port'
        : port.type === 'resource'
          ? port.key
          : undefined
    "
    :style="{
      left: group.colX * unit + 'px',
      top: port.rowTop * unit + 'px',
      width: group.colWidth * unit + 'px',
      height: port.rowHeight * unit + 'px',
      backgroundColor: bg || undefined,
    }"
  >
    <span class="graph-port-label">{{ port.label }}</span>
  </div>
</template>
