<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import './ai-verify-device-graph.css'

// Фокус-схема одного устройства (как схема платформы): в центре карточка
// устройства со столбцами входов и выходов, слева — только устройства,
// подающие в его входы, справа — только принимающие его выходы. Рёбра
// цветные, точка на грани бокса порта.
const props = defineProps({
  device: { type: Object, required: true },
  structure: { type: Object, default: null }
})

const { t } = useI18n()

const W = 860
const PAD = 16
const ROW = 30
const BOX_H = 24
const BOX_W = 124
const SIDE_W = 176
const C_W = 300
const C_X = (W - C_W) / 2
const IN_BX = C_X + 16
const OUT_BX = C_X + C_W - 16 - BOX_W
const SIDE_BX = PAD + 12
const RIGHT_X = W - PAD - SIDE_W
const COLORS = ['#3fb950', '#a371f7', '#f85149', '#d29922', '#58a6ff', '#db6d28', '#f778ba', '#39c5cf']

const parsed = computed(() => {
  const es = (props.structure && Array.isArray(props.structure.edges) && props.structure.edges) || []
  const out = []
  for (const raw of es) {
    const [f, t2] = String(raw).split('->')
    if (!f || !t2) continue
    const from = f.split('.')[0]
    const to = t2.split('.')[0]
    if (!from || !to || from === to) continue
    let sp = f.split('.').slice(1).join('.') || raw
    let tp = t2.split('.').slice(1).join('.') || raw
    if (sp.split('.')[0]?.toLowerCase() === from.toLowerCase()) sp = sp.split('.').slice(1).join('.') || raw
    if (tp.split('.')[0]?.toLowerCase() === to.toLowerCase()) tp = tp.split('.').slice(1).join('.') || raw
    out.push({ raw, from, to, sp, tp, color: COLORS[out.length % COLORS.length] })
  }
  return out
})

const id = computed(() => props.device.id)

function portsOf(list, key) {
  const arr = []
  for (const e of list) {
    let p = arr.find((x) => x.name === e[key])
    if (!p) {
      p = { name: e[key], edges: [] }
      arr.push(p)
    }
    p.edges.push(e)
  }
  return arr
}

function groupByDevice(list, devKey, portKey) {
  const byDev = new Map()
  for (const e of list) {
    if (!byDev.has(e[devKey])) byDev.set(e[devKey], [])
    const ports = byDev.get(e[devKey])
    let p = ports.find((x) => x.name === e[portKey])
    if (!p) {
      p = { name: e[portKey], edges: [] }
      ports.push(p)
    }
    p.edges.push(e)
  }
  return [...byDev.keys()].map((dev) => ({ id: dev, ports: byDev.get(dev) }))
}

const geom = computed(() => {
  const ins = parsed.value.filter((e) => e.to === id.value)
  const outs = parsed.value.filter((e) => e.from === id.value)
  if (!ins.length && !outs.length) return null

  const inputs = portsOf(ins, 'tp')
  const outputs = portsOf(outs, 'sp')

  const left = groupByDevice(ins, 'from', 'sp')
  const right = groupByDevice(outs, 'to', 'tp')
  for (const c of [...left, ...right]) c.h = 34 + c.ports.length * ROW + 14

  const cardH = 66 + Math.max(inputs.length, outputs.length) * ROW + 38

  const stack = (cards) => cards.reduce((s, c) => s + c.h, 0) + Math.max(0, cards.length - 1) * 14
  const svgH = Math.max(220, cardH, stack(left), stack(right)) + 32
  const cy = (svgH - cardH) / 2

  const place = (cards) => {
    let y = (svgH - stack(cards)) / 2
    for (const c of cards) {
      c.y = y
      y += c.h + 14
    }
  }
  place(left)
  place(right)

  const inRowY = (i) => cy + 66 + i * ROW
  const outRowY = (i) => cy + 66 + i * ROW
  const sideRowY = (c, i) => c.y + 34 + i * ROW
  const edges = []
  inputs.forEach((p, i) => {
    for (const e of p.edges) {
      const c = left.find((x) => x.id === e.from)
      if (!c) continue
      const pi = c.ports.findIndex((x) => x.name === e.sp)
      const sx = SIDE_BX + BOX_W
      const sy = sideRowY(c, pi) + BOX_H / 2
      const tx = IN_BX
      const ty = inRowY(i) + BOX_H / 2
      const k = Math.max(30, (tx - sx) * 0.45)
      edges.push({ raw: e.raw, color: e.color, d: `M ${sx} ${sy} C ${sx + k} ${sy}, ${tx - k} ${ty}, ${tx} ${ty}` })
    }
  })
  outputs.forEach((p, i) => {
    for (const e of p.edges) {
      const c = right.find((x) => x.id === e.to)
      if (!c) continue
      const pi = c.ports.findIndex((x) => x.name === e.tp)
      const sx = OUT_BX + BOX_W
      const sy = outRowY(i) + BOX_H / 2
      const tx = RIGHT_X + 12
      const ty = sideRowY(c, pi) + BOX_H / 2
      const k = Math.max(30, (tx - sx) * 0.45)
      edges.push({ raw: e.raw, color: e.color, d: `M ${sx} ${sy} C ${sx + k} ${sy}, ${tx - k} ${ty}, ${tx} ${ty}` })
    }
  })

  return {
    svgH,
    cy,
    cardH,
    inputs: inputs.map((p, i) => ({ ...p, x: IN_BX, y: inRowY(i) })),
    outputs: outputs.map((p, i) => ({ ...p, x: OUT_BX, y: outRowY(i) })),
    left,
    right,
    edges
  }
})

function typeOf(nid) {
  for (const d of (props.structure && props.structure.devices) || []) if (d && d.id === nid) return d.type || ''
  return ''
}

const stateCls = computed(() => {
  const s = props.device.state
  if (s === 'started' || s === 'run') return 'is-run'
  if (s) return 'is-stop'
  return 'is-unknown'
})
</script>

<template>
  <svg
    v-if="geom"
    class="ai-dgraph__svg"
    :viewBox="`0 0 ${W} ${geom.svgH}`"
    :style="{ maxHeight: geom.svgH + 'px' }"
    role="img"
    :aria-label="device.id + ' connections'"
  >
    <path
      v-for="e in geom.edges"
      :key="e.raw"
      class="ai-dgraph__edge"
      :d="e.d"
      :stroke="e.color"
    ><title>{{ e.raw }}</title></path>

    <g v-for="c in geom.left" :key="'l' + c.id" class="ai-dgraph__card">
      <rect :x="PAD" :y="c.y" :width="SIDE_W" :height="c.h" rx="12" />
      <text class="ai-dgraph__card-title" :x="PAD + 14" :y="c.y + 21">{{ c.id.toUpperCase() }}</text>
      <g v-for="(p, i) in c.ports" :key="p.name">
        <rect class="ai-dgraph__box" :x="SIDE_BX" :y="c.y + 34 + i * ROW" :width="BOX_W" :height="BOX_H" rx="7" />
        <text class="ai-dgraph__box-text" :x="SIDE_BX + BOX_W / 2" :y="c.y + 34 + i * ROW + 16.5" text-anchor="middle">{{ p.name }}</text>
        <circle
          v-for="e in p.edges"
          :key="e.raw"
          class="ai-dgraph__dot"
          :cx="SIDE_BX + BOX_W"
          :cy="c.y + 34 + i * ROW + BOX_H / 2"
          r="4.5"
          :fill="e.color"
        />
      </g>
      <title>{{ c.id }}</title>
    </g>

    <g class="ai-dgraph__card ai-dgraph__card--center">
      <rect :x="C_X" :y="geom.cy" :width="C_W" :height="geom.cardH" rx="12" />
      <circle class="ai-dgraph__node-dot" :class="stateCls" :cx="C_X + 16" :cy="geom.cy + 20" r="4.5" />
      <text class="ai-dgraph__center-id" :x="C_X + 28" :y="geom.cy + 24">{{ device.id }}</text>
      <text class="ai-dgraph__col-label" :x="IN_BX + BOX_W / 2" :y="geom.cy + 54" text-anchor="middle">{{ t('svc.ai.dev.inputs') }}</text>
      <text class="ai-dgraph__col-label" :x="OUT_BX + BOX_W / 2" :y="geom.cy + 54" text-anchor="middle">{{ t('svc.ai.dev.outputs') }}</text>
      <g v-for="p in geom.inputs" :key="'i' + p.name">
        <rect class="ai-dgraph__box" :x="p.x" :y="p.y" :width="BOX_W" :height="BOX_H" rx="7" />
        <text class="ai-dgraph__box-text" :x="p.x + BOX_W / 2" :y="p.y + 16.5" text-anchor="middle">{{ p.name }}</text>
        <circle
          v-for="e in p.edges"
          :key="e.raw"
          class="ai-dgraph__dot"
          :cx="p.x"
          :cy="p.y + BOX_H / 2"
          r="4.5"
          :fill="e.color"
        />
      </g>
      <g v-for="p in geom.outputs" :key="'o' + p.name">
        <rect class="ai-dgraph__box" :x="p.x" :y="p.y" :width="BOX_W" :height="BOX_H" rx="7" />
        <text class="ai-dgraph__box-text" :x="p.x + BOX_W / 2" :y="p.y + 16.5" text-anchor="middle">{{ p.name }}</text>
        <circle
          v-for="e in p.edges"
          :key="e.raw"
          class="ai-dgraph__dot"
          :cx="p.x + BOX_W"
          :cy="p.y + BOX_H / 2"
          r="4.5"
          :fill="e.color"
        />
      </g>
      <text v-if="typeOf(device.id)" class="ai-dgraph__center-type" :x="C_X + 16" :y="geom.cy + geom.cardH - 15">{{ typeOf(device.id) }}</text>
    </g>

    <g v-for="c in geom.right" :key="'r' + c.id" class="ai-dgraph__card">
      <rect :x="RIGHT_X" :y="c.y" :width="SIDE_W" :height="c.h" rx="12" />
      <text class="ai-dgraph__card-title" :x="RIGHT_X + 14" :y="c.y + 21">{{ c.id.toUpperCase() }}</text>
      <g v-for="(p, i) in c.ports" :key="p.name">
        <rect class="ai-dgraph__box" :x="RIGHT_X + 12" :y="c.y + 34 + i * ROW" :width="BOX_W" :height="BOX_H" rx="7" />
        <text class="ai-dgraph__box-text" :x="RIGHT_X + 12 + BOX_W / 2" :y="c.y + 34 + i * ROW + 16.5" text-anchor="middle">{{ p.name }}</text>
        <circle
          v-for="e in p.edges"
          :key="e.raw"
          class="ai-dgraph__dot"
          :cx="RIGHT_X + 12"
          :cy="c.y + 34 + i * ROW + BOX_H / 2"
          r="4.5"
          :fill="e.color"
        />
      </g>
      <title>{{ c.id }}</title>
    </g>
  </svg>
</template>
