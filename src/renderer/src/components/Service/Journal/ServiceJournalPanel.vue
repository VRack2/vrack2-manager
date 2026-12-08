<script setup>
import { computed, reactive } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import { useServiceLog } from '../../../composables/useServiceLog.js'
import JournalBreadcrumbs from './JournalBreadcrumbs.vue'
import JournalTimeline from './JournalTimeline.vue'
import JournalTable from './JournalTable.vue'
import './service-journal-panel.css'

// Правая область «Журнал»: фильтры, drill-down таймлайн и таблица записей.
// Всё состояние живёт в useServiceLog — панель остаётся тонкой разметкой.
const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true },
  devices: { type: Array, default: () => [] }
})

const { t } = useI18n()

const deviceIds = computed(() => props.devices.map((d) => d.id))
const sl = reactive(useServiceLog({ sid: () => props.sid, command: props.command, devices: deviceIds }))
</script>

<template>
  <section class="svc-jrn">
    <header class="svc-jrn__head">
      <Icon name="journal" :size="18" />
      <h1 class="svc-jrn__title">{{ t('svc.journal') }}</h1>
    </header>

    <section class="svc-jrn__controls">
      <label class="svc-jrn__field">
        <span class="svc-jrn__field-label">{{ t('svc.jrn.period') }}</span>
        <select v-model="sl.preset" class="svc-jrn__field-select" :disabled="sl.loading" @change="sl.onPresetChange">
          <option v-for="p in sl.PRESETS" :key="p.value" :value="p.value">{{ p.label }}</option>
        </select>
      </label>
      <label class="svc-jrn__field">
        <span class="svc-jrn__field-label">{{ t('svc.jrn.limit') }}</span>
        <select v-model="sl.limit" class="svc-jrn__field-select" :disabled="sl.loading" @change="sl.refresh">
          <option v-for="l in sl.LIMITS" :key="l" :value="l">{{ l }}</option>
        </select>
      </label>
      <label class="svc-jrn__field">
        <span class="svc-jrn__field-label">{{ t('svc.jrn.device') }}</span>
        <select v-model="sl.device" class="svc-jrn__field-select" :disabled="sl.loading" @change="sl.refresh">
          <option value="">{{ t('svc.jrn.deviceAll') }}</option>
          <option v-for="d in sl.devices" :key="d" :value="d">{{ d }}</option>
        </select>
      </label>
      <label class="svc-jrn__field svc-jrn__field--checkbox" :title="t('svc.jrn.rawTip')">
        <input type="checkbox" v-model="sl.raw" :disabled="sl.loading" @change="sl.onRawChange" />
        <span class="svc-jrn__field-label">{{ t('svc.jrn.raw') }}</span>
      </label>
      <span v-if="sl.zoomStack.length" class="svc-jrn__bucket-chip">
        {{ sl.formatRange(sl.zoomStack[sl.zoomStack.length - 1].t, sl.zoomStack[sl.zoomStack.length - 1].e) }}
        <button
          type="button"
          class="svc-jrn__bucket-clear"
          :disabled="sl.loading"
          :title="t('svc.jrn.zoomReset')"
          @click="sl.onZoomReset"
        >
          <Icon name="close" :size="11" />
        </button>
      </span>
      <button class="svc-jrn__refresh" type="button" :disabled="sl.loading" :title="t('svc.jrn.refresh')" @click="sl.refresh">
        <Icon name="restart" :size="14" :class="{ 'svc-jrn__spin': sl.loading }" />
      </button>
    </section>

    <div class="svc-jrn__body" :class="{ blocked: sl.loading }">
      <div v-if="!sl.stats && !sl.error" class="svc-jrn__notice">{{ t('svc.jrn.loading') }}</div>
      <div v-else-if="sl.error" class="svc-jrn__notice svc-jrn__notice--error">{{ sl.error }}</div>
      <template v-else>
        <JournalBreadcrumbs
          :root-label="sl.rootLabel"
          :stack="sl.zoomStack"
          :disabled="sl.loading"
          @select-level="sl.onBreadcrumbClick"
        />
        <JournalTimeline
          :stats="sl.stats"
          :types="sl.typeFilter"
          @update:types="sl.onTypesChange"
          @brush="sl.onBrush"
          @zoom-reset="sl.onZoomReset"
        />
        <JournalTable v-if="sl.journal.entries.rows.length" :log="sl.journal" :sid="sid" :types="sl.typeFilter" />
        <div v-else class="svc-jrn__notice">{{ t('svc.jrn.empty') }}</div>
      </template>
    </div>
  </section>
</template>
