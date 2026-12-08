<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { fmtClock } from '../../../utils/format-time.js'
import EventItem from '../../Events/EventItem.vue'
import AiVerifyDeviceGraph from './AiVerifyDeviceGraph.vue'
import './ai-verify-evidence-devices.css'

// Строки устройств из бандла улик: состояние, счётчики, и три сворачиваемых
// раздела панели: события (lastAlert/lastError общим виджетом EventItem —
// тот же путь-заголовок и JsonValueNode, что в ленте устройства), схема связей
// из structure и shares. structure опционален: в модалке отчёта есть, в
// представлении бандла мета показана своим футером.
const props = defineProps({
  devices: { type: Array, required: true },
  structure: { type: Object, default: null },
  sid: { type: String, default: '' }
})

const { t } = useI18n()

const RUNNING = ['started', 'run']

const typeById = computed(() => {
  const m = new Map()
  for (const d of (props.structure && props.structure.devices) || []) if (d && d.id) m.set(d.id, d.type)
  return m
})

const edgeTotal = computed(() => ((props.structure && props.structure.edges) || []).length)

function running(d) {
  return RUNNING.includes(d.state)
}

function eventsOf(d) {
  const out = []
  if (d.lastAlert) out.push(eventFrom(d.lastAlert, 'alert', d))
  if (d.lastError) out.push(eventFrom(d.lastError, 'error', d))
  return out
}

// lastAlert/lastError в общий контракт ленты: сообщение берём из data (у
// платформы data — строка или объект с message), при раскрытии показываем
// полезную нагрузку — trace (стек), а если его нет — data.
function eventFrom(obj, type, d) {
  const raw = obj && obj.data
  const msg =
    (typeof raw === 'string' && raw) ||
    (raw && typeof raw.message === 'string' && raw.message) ||
    (obj && typeof obj.message === 'string' && obj.message) ||
    ''
  return {
    event: {
      id: null,
      target: type,
      message: msg,
      trace: (obj && (obj.trace ?? raw)) ?? null,
      timestamp: Number(obj && obj.at) || 0
    },
    device: d.id
  }
}

const HIDDEN = new Set(['lastUsage', 'lastAuth'])

function shareEntries(shares) {
  const out = []
  for (const [k, v] of Object.entries(shares || {})) {
    if (HIDDEN.has(k) || v === null || v === '') continue
    if (Array.isArray(v)) {
      if (v.length && v.every((x) => x !== null && typeof x !== 'object')) out.push([k, v.join(', ')])
    } else if (typeof v === 'object') {
      for (const [k2, v2] of Object.entries(v)) {
        if (v2 === null || v2 === '' || typeof v2 === 'object') continue
        out.push([k + '.' + k2, v2])
      }
    } else out.push([k, v])
  }
  return out
}

function fmtBytes(n) {
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB'
  if (n >= 1024) return Math.round(n / 1024) + ' KB'
  return n + ' B'
}

function fmtVal(key, v) {
  if (typeof v === 'boolean') return v ? t('svc.ai.dev.yes') : t('svc.ai.dev.no')
  if (typeof v === 'number') {
    if (v > 1e11) return fmtClock(v)
    if (/(bytes|Bytes)$/.test(key)) return fmtBytes(v)
    return v.toLocaleString('ru-RU')
  }
  return String(v)
}
</script>

<template>
  <div class="ai-evd">
    <ul class="ai-evd__list">
      <li v-for="d in devices" :key="d.id" class="ai-evd__item" :class="{ 'has-err': (d.errorCount || 0) > 0 }">
        <div class="ai-evd__head">
          <span class="ai-evd__dot" :class="running(d) ? 'is-run' : 'is-stop'" />
          <code class="ai-evd__id">{{ d.id }}</code>
          <span v-if="typeById.get(d.id)" class="ai-evd__type">{{ typeById.get(d.id) }}</span>
          <span class="ai-evd__state" :class="running(d) ? 'is-run' : 'is-stop'">{{ d.state }}</span>
          <span class="ai-evd__spacer" />
          <span v-if="(d.alertCount || 0) > 0" class="ai-evd__chip is-warn">
            <Icon name="warning" :size="11" />
            {{ d.alertCount }}
          </span>
          <span v-if="(d.errorCount || 0) > 0" class="ai-evd__chip is-danger">err {{ d.errorCount }}</span>
        </div>
        <details v-if="eventsOf(d).length" class="ai-evd__sect">
          <summary>
            <Icon class="ai-evd__caret" name="chevron" :size="16" />
            <span>{{ t('svc.ai.dev.events') }}</span>
          </summary>
          <div class="ai-evd__sect-body">
            <ul class="ai-evd__events">
              <EventItem
                v-for="ev in eventsOf(d)"
                :key="ev.event.target"
                :event="ev.event"
                :service="sid"
                :device="ev.device"
              />
            </ul>
          </div>
        </details>
        <details v-if="structure" class="ai-evd__sect">
          <summary>
            <Icon class="ai-evd__caret" name="chevron" :size="16" />
            <span>{{ t('svc.ai.dev.graph') }}</span>
          </summary>
          <div class="ai-evd__sect-body">
            <AiVerifyDeviceGraph :device="d" :structure="structure" />
          </div>
        </details>
        <details v-if="shareEntries(d.shares).length" class="ai-evd__sect">
          <summary>
            <Icon class="ai-evd__caret" name="chevron" :size="16" />
            <span>{{ t('svc.ai.dev.shares') }}</span>
          </summary>
          <div class="ai-evd__sect-body">
            <dl class="ai-evd__kv">
              <template v-for="[k, v] in shareEntries(d.shares)" :key="k">
                <dt>{{ k }}</dt>
                <dd>{{ fmtVal(k, v) }}</dd>
              </template>
            </dl>
          </div>
        </details>
      </li>
    </ul>
    <p v-if="structure" class="ai-evd__meta">
      {{ t('svc.ai.structure', { d: (structure.digest || '').slice(0, 8), n: devices.length }) }}
      <template v-if="edgeTotal"> · {{ t('svc.ai.dev.edges', { n: edgeTotal }) }}</template>
    </p>
  </div>
</template>
