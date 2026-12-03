<script setup>
/* eslint-disable no-undef */
import { computed, ref } from 'vue';
import GraphPortGroup from './GraphPortGroup.vue';
import './graph-device.css';

const props = defineProps({
  node: { type: Object, required: true },
  unit: { type: Number, required: true },
  zoom: { type: Number, default: 1 },
  draggable: { type: Boolean, default: true },
  /** Selected for a group drag (painted red). */
  selected: { type: Boolean, default: false },
});
const emit = defineEmits(['drag', 'move', 'select']);

// Card chrome: header (name) and footer (type) can be switched off per node
// via the `chrome` descriptor (e.g. merged column cards in local schemes).
const chrome = computed(() => {
  const c = props.node.chrome ?? {};
  return {
    header: c.header !== false,
    footer: c.footer !== false && !props.node.compact,
  };
});

// Screen pixels per world unit — used to convert drag deltas back to units.
const scale = computed(() => props.unit * (props.zoom ?? 1));

const drag = ref(null);

const onMouseDown = (e) => {
  if (!props.draggable) return;
  e.preventDefault();
  e.stopPropagation(); // don't let the canvas start panning
  drag.value = { sx: e.clientX, sy: e.clientY, nx: props.node.x, ny: props.node.y, shift: e.shiftKey };
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
};

const onMouseMove = (e) => {
  if (!drag.value) return;
  drag.value.moved =
    drag.value.moved || Math.abs(e.clientX - drag.value.sx) + Math.abs(e.clientY - drag.value.sy) > 4;
  if (!drag.value.moved) return;
  const x = drag.value.nx + (e.clientX - drag.value.sx) / scale.value;
  const y = drag.value.ny + (e.clientY - drag.value.sy) / scale.value;
  emit('drag', props.node.id, x, y);
};

const onMouseUp = (e) => {
  window.removeEventListener('mousemove', onMouseMove);
  window.removeEventListener('mouseup', onMouseUp);
  const d = drag.value;
  drag.value = null;
  if (!d) return;
  // A press without movement is a click: select the card (shift toggles).
  if (!d.moved) {
    emit('select', props.node.id, d.shift);
    return;
  }
  const x = Math.round(d.nx + (e.clientX - d.sx) / scale.value);
  const y = Math.round(d.ny + (e.clientY - d.sy) / scale.value);
  emit('move', props.node.id, x, y);
};
</script>

<template>
  <div
    class="graph-device"
    :class="{ 'is-compact': node.compact, 'is-static': !draggable, 'is-selected': selected }"
    :style="{
      left: node.x * unit + 'px',
      top: node.y * unit + 'px',
      width: node.width * unit + 'px',
      height: node.height * unit + 'px',
    }"
    @mousedown="onMouseDown"
  >
    <div v-if="chrome.header" class="graph-device-header" :style="{ height: unit + 'px' }">
      {{ node.label }}
    </div>

    <GraphPortGroup
      v-for="g in node.inputGroups"
      :key="'in-' + g.key"
      :group="g"
      :unit="unit"
      :compact="node.compact"
    />
    <GraphPortGroup
      v-for="g in node.outputGroups"
      :key="'out-' + g.key"
      :group="g"
      :unit="unit"
      :compact="node.compact"
    />

    <div
      v-if="chrome.footer"
      class="graph-device-footer"
      :style="{ top: (node.height - 1) * unit + 'px', height: unit + 'px' }"
    >
      {{ node.type }}
    </div>
  </div>
</template>
