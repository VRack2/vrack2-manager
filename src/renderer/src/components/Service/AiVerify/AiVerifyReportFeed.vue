<script setup>
import { ref, onMounted, computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { fmtDate, fmtClock } from '../../../utils/format-time.js'
import { formatDuration } from '../../../utils/format-duration.js'
import './ai-verify-report-feed.css'

// Лента отчётов aiVerifyReportList: панель фильтров (ПЕРИОД/ЗАПИСЕЙ),
// строка «последних N из M» и карточки-отчёты — они сами панели (bg-elev),
// без контейнера-обёртки: статус/время/автор + вердикт/бандл, ниже — вывод
// модели. Fail показывают только лампочка и чип; клик открывает модалку.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true }
})
const emit = defineEmits(['open'])

const { t } = useI18n()
const rows = ref([])
const total = ref(0)
const loading = ref(true)
const error = ref('')
const period = ref('now-7d:now')
const limit = ref(50)

async function load() {
  loading.value = true
  error.value = ''
  const res = await props.command('aiVerifyReportList', { service: props.sid, period: period.value, limit: Number(limit.value) })
  if (res.ok && res.data && Array.isArray(res.data.rows)) {
    rows.value = [...res.data.rows].reverse()
    total.value = Number(res.data.total) || rows.value.length
  } else {
    rows.value = []
    total.value = 0
    error.value = res.error || 'aiVerifyReportList failed'
  }
  loading.value = false
}

const periodLabel = computed(() => {
  const m = /^now-(\d+)([smhdw]):now$/.exec(period.value)
  if (!m) return ''
  const ms = Number(m[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[m[2]]
  return `${fmtDate(Date.now() - ms)} — ${fmtDate(Date.now())}`
})

function totalVerdicts(r) {
  const v = r.verdicts || {}
  return (v.ok || 0) + (v.fail || 0) + (v.inconclusive || 0) + (v['no-data'] || 0) + (v.skipped || 0)
}

function ago(ts) {
  return t('svc.ai.ago', { time: formatDuration(Date.now() - Number(ts)) })
}

function exact(ts) {
  return `${fmtDate(Number(ts))} ${fmtClock(Number(ts) || 0)}`
}

onMounted(load)
defineExpose({ reload: load })
</script>

<template>
  <section class="ai-feed">
    <div class="ai-feed__controls">
      <label class="ai-feed__field">
        <span class="ai-feed__field-label">{{ t('svc.jrn.period') }}</span>
        <select v-model="period" class="ai-feed__field-select" :disabled="loading" @change="load">
          <option value="now-1d:now">{{ t('svc.ai.period.1d') }}</option>
          <option value="now-7d:now">{{ t('svc.ai.period.7d') }}</option>
          <option value="now-30d:now">{{ t('svc.ai.period.30d') }}</option>
        </select>
      </label>
      <label class="ai-feed__field">
        <span class="ai-feed__field-label">{{ t('svc.jrn.limit') }}</span>
        <select v-model="limit" class="ai-feed__field-select" :disabled="loading" @change="load">
          <option :value="25">25</option>
          <option :value="50">50</option>
          <option :value="100">100</option>
        </select>
      </label>
      <button class="ai-feed__refresh" type="button" :disabled="loading" :title="t('svc.ai.refresh')" @click="load">
        <Icon name="restart" :size="14" />
      </button>
    </div>

    <p v-if="loading" class="notice">{{ t('svc.ai.loading') }}</p>
    <p v-else-if="error" class="notice">{{ error }}</p>
    <p v-else-if="!rows.length" class="notice">{{ t('svc.ai.journalEmpty') }}</p>
    <template v-else>
      <header class="ai-feed__header">
        <span class="ai-feed__count">{{ t('svc.jrn.latest', { shown: rows.length, total }) }}</span>
        <span v-if="periodLabel" class="ai-feed__range">{{ periodLabel }}</span>
      </header>
      <ol class="ai-feed__list">
        <li v-for="r in rows" :key="r.id" class="ai-feed__item" :class="{ 'is-fail': (r.verdicts?.fail || 0) > 0 }">
          <button type="button" class="ai-feed__row" @click="emit('open', r.id)">
            <span class="ai-feed__card-top">
              <span class="ai-feed__lead">
                <span class="ai-feed__dot" :class="(r.verdicts?.fail || 0) > 0 ? 'is-fail' : 'is-ok'" />
                <span class="ai-feed__time" :title="exact(r.ts)">{{ ago(r.ts) }}</span>
                <span class="ai-feed__device" :title="r.author">
                  <span class="ai-feed__avatar">{{ (r.author || '?').trim().charAt(0).toUpperCase() }}</span>
                  <span class="ai-feed__device-name">{{ r.author || '—' }}</span>
                </span>
              </span>
              <span class="ai-feed__bundle">
                <span
                  v-if="(r.verdicts?.fail || 0) > 0"
                  class="ai-feed__verdict is-fail"
                  :title="JSON.stringify(r.verdicts)"
                >fail {{ r.verdicts.fail }}/{{ totalVerdicts(r) }}</span>
                <span v-else class="ai-feed__verdict" :title="JSON.stringify(r.verdicts)">{{ t('svc.ai.rowOk', { n: r.verdicts?.ok || 0, t: totalVerdicts(r) }) }}</span>
                <span
                  v-if="r.hasBundle"
                  class="ai-feed__hash"
                  :title="t('svc.ai.bundleTip', { hash: r.bundleHash })"
                >{{ (r.bundleHash || '').slice(0, 8) }}</span>
                <span v-else class="ai-feed__hash ai-feed__hash--none">{{ t('svc.ai.noBundle') }}</span>
              </span>
            </span>
            <span class="ai-feed__summary" :title="r.summary">{{ r.summary || '—' }}</span>
          </button>
        </li>
      </ol>
    </template>
  </section>
</template>
