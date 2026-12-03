<script setup>
import { computed } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import ServiceDetailsCard from '../Service/Info/ServiceDetailsCard.vue'
import './server.css'

// Панель системной информации сервера (из VRack2-команды systemInfo).
// Реальная структура: { os, cpu, node, user, network }.
const props = defineProps({
  info: { type: Object, default: null }
})

const { t } = useI18n()

const info = computed(() => props.info || {})
const os = computed(() => info.value.os || {})
const cpu = computed(() => info.value.cpu || {})
const node = computed(() => info.value.node || info.value.nodejs || {})
const user = computed(() => info.value.user || {})

function dash(v) {
  return v === null || v === undefined || v === '' ? '—' : v
}

// Аптайм приходит уже отформатированной строкой (например "5256.54 minutes");
// для чисел (секунд) оставляем фолбэк-форматирование.
function formatUptime(v) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'string') return v
  const min = v / 60
  if (min < 60) return min.toFixed(2) + ' min'
  return (min / 60).toFixed(2) + ' h'
}

const rows = computed(() => [
  {
    icon: 'server',
    title: t('home.sysinfo'),
    items: [
      { label: t('home.hostname'), value: dash(user.value.hostname) },
      { label: t('home.platform'), value: dash(os.value.platform) },
      { label: t('home.osType'), value: dash(os.value.type) },
      { label: t('home.release'), value: dash(os.value.release) },
      { label: t('home.arch'), value: dash(os.value.arch) }
    ]
  },
  {
    icon: 'cpu',
    title: t('home.cpu'),
    items: [
      { label: t('home.cpuModel'), value: dash(cpu.value.model) },
      { label: t('home.cpuCores'), value: dash(cpu.value.cores) },
      { label: t('home.cpuSpeed'), value: dash(cpu.value.speed) }
    ]
  },
  {
    icon: 'node',
    title: t('home.node'),
    items: [
      { label: t('home.nodeVersion'), value: dash(node.value.version) },
      { label: t('home.nodeV8'), value: dash(node.value.v8) },
      { label: t('home.nodeOpenSSL'), value: dash(node.value.openssl) },
      { label: t('home.nodePid'), value: dash(node.value.pid) },
      { label: t('home.nodeUptime'), value: formatUptime(node.value.uptime) }
    ]
  }
])
</script>

<template>
  <div class="srv-info">
    <ServiceDetailsCard
      v-for="card in rows"
      :key="card.title"
      :icon="card.icon"
      :title="card.title"
      :rows="card.items"
    />
  </div>
</template>