<script setup>
/* eslint-disable no-undef */
import './graph-edge.css';

defineProps({
  edge: { type: Object, required: true },
});
</script>

<template>
  <path
    :d="edge.d"
    class="graph-edge"
    fill="none"
    :stroke="edge.color"
    stroke-width="0.14"
    stroke-linecap="round"
  />
</template>
