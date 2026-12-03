<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import ServiceDetailsCard from './ServiceDetailsCard.vue'
import ServiceMetricsPanel from './ServiceMetricsPanel.vue'
import { formatDuration } from '../../../utils/format-duration.js'
import './service-info-panel.css'

// Правая область «Информация»: статус, сведения сервиса, метаданные, график памяти.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true },
  service: { type: Object, default: null } // запись из ServicesStore
})

const { t } = useI18n()
const meta = ref(null)
let metaTimer = null

async function loadMeta() {
  meta.value = null
  const res = await props.command('serviceMeta', { service: props.sid })
  if (res.ok) meta.value = res.data
}

onMounted(() => {
  loadMeta()
  metaTimer = setInterval(loadMeta, 30000)
})

watch(
  () => props.sid,
  () => loadMeta()
)

onBeforeUnmount(() => {
  if (metaTimer) clearInterval(metaTimer)
})

function bool(v) {
  return v ? t('common.yes') : t('common.no')
}

function textOrDash(v) {
  return v === null || v === undefined || v === '' ? '—' : String(v)
}

const run = computed(() => Boolean(props.service && props.service.run))

const statusText = computed(() => {
  if (!run.value) return t('svc.stopped')
  const svc = props.service
  if (svc.startedAt) return t('svc.startedAgo', { time: formatDuration(Date.now() - svc.startedAt) })
  return t('svc.running')
})

const serviceRows = computed(() => {
  const s = props.service || {}
  return [
    { label: 'ID', value: textOrDash(s.id) },
    { label: t('svc.f.deleted'), value: bool(Boolean(s.deleted)) },
    { label: t('svc.f.filePath'), value: textOrDash(s.filePath), path: true },
    { label: t('svc.f.structurePath'), value: textOrDash(s.structurePath), path: true },
    { label: t('svc.f.metaPath'), value: textOrDash(s.metaPath), path: true },
    { label: t('svc.f.configPath'), value: textOrDash(s.configPath), path: true }
  ]
})

const metaRows = computed(() => {
  const m = meta.value || {}
  return [
    { label: t('svc.f.name'), value: textOrDash(m.name ?? (props.service && props.service.name)) },
    { label: t('svc.f.group'), value: textOrDash(m.group ?? (props.service && props.service.group)) },
    { label: t('svc.f.version'), value: textOrDash(m.version) },
    { label: t('svc.f.system'), value: bool(Boolean(m.system)) },
    { label: t('svc.f.autoStart'), value: bool(Boolean(m.autoStart)) },
    { label: t('svc.f.autoReload'), value: bool(Boolean(m.autoReload)) },
    { label: t('svc.f.isolated'), value: bool(Boolean(m.isolated)) }
  ]
})

const description = computed(() => {
  const d = meta.value && meta.value.description
  return d === null || d === undefined || d === '' ? '' : String(d)
})
</script>

<template>
  <div class="svc-info">
    <header class="svc-info__head">
      <h1 class="svc-info__title">{{ t('svc.information') }}</h1>
      <div class="svc-info__status" :class="run ? 'is-run' : 'is-stop'">
        <span class="svc-info__dot" aria-hidden="true"></span>
        <span>{{ statusText }}</span>
      </div>
    </header>

    <div class="svc-info__grid">
      <ServiceDetailsCard icon="server" :title="t('svc.cardService')" :rows="serviceRows" />
      <ServiceDetailsCard icon="info" :title="t('svc.cardMeta')" :rows="metaRows" />
    </div>

    <section v-if="description" class="svc-card card svc-info__desc">
      <h3 class="svc-card__title">
        <span class="svc-card__icon"><Icon name="file" :size="16" /></span>
        {{ t('svc.cardDescription') }}
      </h3>
      <p class="svc-info__desc-text">{{ description }}</p>
    </section>

    <ServiceMetricsPanel
      :key="sid + ':' + Boolean(meta && meta.isolated)"
      :command="command"
      :sid="sid"
      :title="t('svc.chartMemory', { name: (service && service.name) || sid })"
      :run="run"
      :isolated="Boolean(meta && meta.isolated)"
    />
  </div>
</template>
