<script setup>
/* eslint-disable no-undef */
import './graph-port.css';

defineProps({
  port: { type: Object, required: true },
  group: { type: Object, required: true },
  unit: { type: Number, required: true },
});
</script>

<template>
  <div
    class="graph-port"
    :class="{ 'is-input': port.direction === 'input', 'is-return': port.type === 'return' }"
    :title="port.type === 'return' ? 'return port' : undefined"
    :style="{
      left: group.colX * unit + 'px',
      top: port.rowTop * unit + 'px',
      width: group.colWidth * unit + 'px',
      height: port.rowHeight * unit + 'px',
    }"
  >
    <span class="graph-port-label">{{ port.label }}</span>
  </div>
</template>
