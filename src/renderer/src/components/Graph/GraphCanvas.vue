<script setup>
/* eslint-disable no-undef */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { GraphEngine } from '../../graph/GraphEngine';
import { StructureLayout } from '../../graph/structure-layout.js';
import { returnArrowPath } from '../../graph/return-arrow.js';
import GraphDevice from './GraphDevice.vue';
import GraphEdge from './GraphEdge.vue';
import './graph-canvas.css';

const props = defineProps({
  /** Structure in RawStructure format — the single input of the widget. */
  structure: { type: Object, required: true },
  /** Pixels per grid unit (default 44). */
  unit: { type: Number, default: 44 },
  /** Layout direction (default 'LR'). */
  direction: { type: String, default: 'LR' },
  /** Vertical gap between stacked devices in units (engine default 2). */
  nodeGap: { type: Number, default: null },
  /** Allow dragging device cards (false pins them to the auto layout). */
  draggable: { type: Boolean, default: true },
  /**
   * Saved device cells { [id]: { x, y } } (grid units) applied on top of the
   * auto layout; devices without an entry stay auto-placed.
   */
  positions: { type: Object, default: null },
});

const unit = computed(() => props.unit ?? 44);
const uid = 'grid-' + Math.random().toString(36).slice(2, 8);

const engine = new GraphEngine(props.structure, {
  unit: props.unit ?? 44,
  layoutOptions: {
    direction: props.direction,
    ...(props.nodeGap != null ? { nodeGap: props.nodeGap } : {}),
  },
});

/** Re-apply saved cells after any position reset (structure swap, auto). */
const seedPositions = () => {
  if (!props.positions) return;
  for (const [id, pos] of Object.entries(props.positions)) {
    engine.setNodePosition(id, pos.x, pos.y, false);
  }
};

seedPositions();
const scene = ref(engine.layout());

/* ------------------------------ selection ----------------------------- */
// Shift+click adds devices to the selection (painted red); dragging any
// selected device moves the whole group. A plain background click clears it.
const selection = ref(new Set());

const onDeviceSelect = (id, shift) => {
  const next = shift ? new Set(selection.value) : new Set();
  if (shift && next.has(id)) next.delete(id);
  else next.add(id);
  selection.value = next;
};

const clearSelection = () => {
  if (selection.value.size) selection.value = new Set();
};

/* ----------------------------- pan & zoom ----------------------------- */
const canvasRef = ref(null);
const pan = ref({ x: 0, y: 0 });
const zoom = ref(1);
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 3;

const worldStyle = computed(() => ({
  transform: `translate(${pan.value.x}px, ${pan.value.y}px) scale(${zoom.value})`,
  transformOrigin: '0 0',
  // Text sizes inside device cards scale with the grid unit (see graph CSS).
  '--gu': unit.value + 'px',
}));

// The dashed grid extends well beyond the graph bounds so the whole viewport
// stays gridded while panning. Margin in units (kept a multiple of 1 so the
// grid lines stay aligned with the unit grid the devices snap to).
const gridMargin = computed(() => 120 * unit.value);

const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/* --------------------------- view animation --------------------------- */
let animFrame = null;
const stopViewAnim = () => {
  if (animFrame !== null) cancelAnimationFrame(animFrame);
  animFrame = null;
};

/** Smoothly move the camera to a target zoom/pan (ease-out cubic, ~350ms). */
const animateView = (toZoom, toPan) => {
  stopViewAnim();
  const fromZoom = zoom.value;
  const fromPan = { ...pan.value };
  const start = performance.now();
  const dur = 350;
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const step = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const k = ease(t);
    zoom.value = fromZoom + (toZoom - fromZoom) * k;
    pan.value = {
      x: fromPan.x + (toPan.x - fromPan.x) * k,
      y: fromPan.y + (toPan.y - fromPan.y) * k,
    };
    animFrame = t < 1 ? requestAnimationFrame(step) : null;
  };
  animFrame = requestAnimationFrame(step);
};

let panning = null;

const onCanvasMouseDown = (e) => {
  stopViewAnim();
  // Device drags stopPropagation themselves; only pan when the background is hit.
  if (e.target.closest && e.target.closest('.graph-device')) return;
  panning = { sx: e.clientX, sy: e.clientY, px: pan.value.x, py: pan.value.y };
  window.addEventListener('mousemove', onPanMove);
  window.addEventListener('mouseup', onPanUp);
};
const onPanMove = (e) => {
  if (!panning) return;
  stopViewAnim();
  pan.value.x = panning.px + (e.clientX - panning.sx);
  pan.value.y = panning.py + (e.clientY - panning.sy);
  panning.moved =
    panning.moved || Math.abs(e.clientX - panning.sx) + Math.abs(e.clientY - panning.sy) > 4;
};
const onPanUp = () => {
  window.removeEventListener('mousemove', onPanMove);
  window.removeEventListener('mouseup', onPanUp);
  // Background press without movement = click: drop the selection.
  if (panning && !panning.moved) clearSelection();
  panning = null;
};

const onWheel = (e) => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  e.preventDefault();
  stopViewAnim();
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const z0 = zoom.value;
  const factor = Math.exp(-e.deltaY * 0.0015);
  const z1 = clampZoom(z0 * factor);
  if (z1 === z0) return;
  // Keep the point under the cursor fixed while zooming.
  pan.value.x = mx - (mx - pan.value.x) * (z1 / z0);
  pan.value.y = my - (my - pan.value.y) * (z1 / z0);
  zoom.value = z1;
};

/** Center + scale the graph to fit the viewport (optionally animated).
 *  Bounds come from the node bounding box, not scene.width/height: saved
 *  cells (display.row/col) can start far from the origin, and the empty
 *  0→min band would shrink the scale and push the content off center. */
const fit = (animate = false) => {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  const nodes = scene.value.nodes;
  if (nodes.length === 0 || cw <= 0 || ch <= 0) return;
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + n.width));
  const maxY = Math.max(...nodes.map((n) => n.y + n.height));
  const gw = (maxX - minX) * unit.value;
  const gh = (maxY - minY) * unit.value;
  // Fit must actually fit: the required scale may go below the interactive
  // MIN_ZOOM (wheel), only the upper bound is clamped here.
  const z = Math.min(MAX_ZOOM, Math.min(cw / gw, ch / gh) * 0.92);
  const target = { x: (cw - gw * z) / 2 - minX * unit.value * z, y: (ch - gh * z) / 2 - minY * unit.value * z };
  if (animate) {
    animateView(z, target);
  } else {
    stopViewAnim();
    zoom.value = z;
    pan.value = target;
  }
};

/** "auto" button: reset user drag positions, re-layout, glide the camera to fit. */
const autoLayout = () => {
  engine.clearPositions();
  scene.value = engine.layout();
  fit(true);
};

onMounted(() => {
  const canvas = canvasRef.value;
  canvas?.addEventListener('wheel', onWheel, { passive: false });
  fit();
});
onBeforeUnmount(() => {
  canvasRef.value?.removeEventListener('wheel', onWheel);
  onPanUp();
});

/* ------------------------------ reactivity ---------------------------- */
watch(unit, (u) => {
  engine.setUnit(u);
  scene.value = engine.layout();
  fit();
});
watch(
  () => props.structure,
  (s) => {
    engine.setStructure(s);
    seedPositions();
    selection.value = new Set();
    groupDrag = null;
    scene.value = engine.layout();
    fit();
  },
  { deep: true },
);

/**
 * All port anchor dots in one flat list — rendered on the TOPMOST layer (above
 * the edges) so a dot always covers the lines meeting at its connection point.
 */
const portDots = computed(() =>
  scene.value.nodes.flatMap((n) =>
    [...n.inputGroups, ...n.outputGroups].flatMap((g) =>
      g.ports
        .filter((p) => p.anchor)
        .map((p) => ({
          id: n.id + '.' + p.key,
          x: p.anchor.x,
          y: p.anchor.y,
          color: p.color ?? (p.type === 'return' ? '#34d399' : '#6b6c73'),
          glow: Boolean(p.color),
          isReturn: p.type === 'return',
          // The return arrow sits at the row end opposite its text side:
          // output rows put it left of the label, input rows right of it.
          arrowX:
            p.type === 'return'
              ? n.x + (p.direction === 'output' ? g.colX + 0.35 : g.colX + g.colWidth - 0.35)
              : null,
        })),
    ),
  ),
);

/**
 * Drag bookkeeping for group moves: when the dragged card belongs to a
 * multi-device selection, every selected device is offset by the same delta,
 * measured against the positions captured at the first drag event.
 */
let groupDrag = null; // { anchor, base: Map(id -> {x, y}) }

const offsetSelection = (anchor, x, y, snap) => {
  const start = groupDrag.base.get(anchor);
  if (!start) return;
  const dx = x - start.x;
  const dy = y - start.y;
  for (const [id, p] of groupDrag.base) {
    engine.setNodePosition(id, p.x + dx, p.y + dy, snap);
  }
};

const onDrag = (id, x, y) => {
  if (selection.value.has(id) && selection.value.size > 1) {
    if (!groupDrag || groupDrag.anchor !== id) {
      groupDrag = {
        anchor: id,
        base: new Map(
          scene.value.nodes
            .filter((n) => selection.value.has(n.id))
            .map((n) => [n.id, { x: n.x, y: n.y }])
        ),
      };
    }
    offsetSelection(id, x, y, false);
  } else {
    groupDrag = null;
    engine.setNodePosition(id, x, y, false);
  }
  scene.value = engine.layout();
};
const onMove = (id, x, y) => {
  if (groupDrag && groupDrag.anchor === id) {
    offsetSelection(id, x, y, true);
    groupDrag = null;
  } else {
    groupDrag = null;
    engine.setNodePosition(id, x, y, true);
  }
  scene.value = engine.layout();
};

/** Current on-screen cells for every device, rounded to whole grid units. */
const currentPositions = () => StructureLayout.snapshot(scene.value.nodes);

defineExpose({ autoLayout, fit, currentPositions });
</script>

<template>
  <div ref="canvasRef" class="graph-canvas" @mousedown="onCanvasMouseDown">
    <!-- Toolbar — pinned to the canvas corner, outside the world. -->
    <div class="graph-toolbar">
      <slot name="toolbar" />
      <button
        type="button"
        class="graph-auto"
        title="Auto layout: recompute device positions and fit view"
        @mousedown.stop
        @click="autoLayout"
      >
        auto
      </button>
    </div>
    <div class="graph-world" :style="worldStyle">
      <!-- Dashed grid (world pixel space, extended beyond the graph). -->
      <svg
        class="graph-grid"
        :style="{
          left: -gridMargin + 'px',
          top: -gridMargin + 'px',
          width: scene.width * unit + 2 * gridMargin + 'px',
          height: scene.height * unit + 2 * gridMargin + 'px',
        }"
        aria-hidden="true"
      >
        <defs>
          <pattern :id="uid" :width="unit" :height="unit" patternUnits="userSpaceOnUse">
            <path
              :d="`M ${unit} 0 L 0 0 0 ${unit}`"
              fill="none"
              stroke="rgba(255,255,255,0.06)"
              stroke-width="1"
              stroke-dasharray="3 5"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" :fill="`url(#${uid})`" />
      </svg>

      <!-- Devices. -->
      <GraphDevice
        v-for="n in scene.nodes"
        :key="n.id"
        :node="n"
        :unit="unit"
        :zoom="zoom"
        :draggable="draggable"
        :selected="selection.has(n.id)"
        @drag="onDrag"
        @move="onMove"
        @select="onDeviceSelect"
      />

      <!-- Edges (unit space) — drawn on top of devices, semi-transparent. -->
      <svg
        class="graph-edges"
        :viewBox="`0 0 ${scene.width} ${scene.height}`"
        preserveAspectRatio="none"
        :style="{ width: scene.width * unit + 'px', height: scene.height * unit + 'px' }"
      >
        <GraphEdge v-for="e in scene.edges" :key="e.id" :edge="e" />

        <!-- Connection dots — topmost, covering the lines at their ends. -->
        <template v-for="d in portDots" :key="'dot-' + d.id">
          <circle
            v-if="d.glow"
            :cx="d.x"
            :cy="d.y"
            r="0.17"
            fill="none"
            :stroke="d.color"
            stroke-width="0.1"
            stroke-opacity="0.3"
          />
          <!-- Return ports: hollow ring + an arrow above the dot pointing
               back toward the card, so the return direction reads by shape. -->
          <path v-if="d.isReturn" :d="returnArrowPath(d.arrowX, d.y)" fill="#ffffff" />
          <circle
            v-if="d.isReturn"
            :cx="d.x"
            :cy="d.y"
            r="0.13"
            fill="none"
            :stroke="d.color"
            stroke-width="0.07"
          />
          <circle
            v-else
            :cx="d.x"
            :cy="d.y"
            r="0.114"
            fill="#1b1c20"
            :stroke="d.color"
            stroke-width="0.045"
          />
        </template>
      </svg>
    </div>
  </div>
</template>
