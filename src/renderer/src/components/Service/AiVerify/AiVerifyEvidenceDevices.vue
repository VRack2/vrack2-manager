<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import './ai-verify-evidence-devices.css'

// Таблица устройств из бандла улик: состояние, алерты, ошибки.
defineProps({
  devices: { type: Array, required: true }
})

const { t } = useI18n()
</script>

<template>
  <table class="ai-evd__table">
    <thead>
      <tr>
        <th>{{ t('svc.ai.col.device') }}</th>
        <th>state</th>
        <th>{{ t('svc.ai.col.alerts') }}</th>
        <th>{{ t('svc.ai.col.errs') }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="d in devices" :key="d.id">
        <td class="ai-evd__mono">{{ d.id }}</td>
        <td :class="d.state === 'run' || d.state === 'started' ? 'is-run' : 'is-stop'">{{ d.state }}</td>
        <td>{{ d.alertCount ?? 0 }}</td>
        <td>{{ d.errorCount ?? 0 }}</td>
      </tr>
    </tbody>
  </table>
</template>
