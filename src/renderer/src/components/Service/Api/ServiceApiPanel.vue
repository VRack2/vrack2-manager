<script setup>
// Правая область «API Сервиса»: список команд внутреннего API сервиса
// (serviceCommandsList) + деталь выбранной команды. Виджеты списка и детали
// переиспользуются из секции API сессии.
import { onMounted, ref } from 'vue'
import CommandList from '../../Api/CommandList.vue'
import CommandDetail from '../../Api/CommandDetail.vue'
import { useI18n } from '../../../composables/useI18n.js'
import '../../../styles/api.css'
import './service-api-panel.css'

const props = defineProps({
  command: { type: Function, required: true },
  sid: { type: String, required: true }
})

const { t } = useI18n()
const commands = ref([])
const selected = ref(null)
const error = ref('')

async function load() {
  const res = await props.command('serviceCommandsList', { service: props.sid })
  if (res.ok) {
    const raw = res.data
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    commands.value = Object.entries(obj).map(([name, c]) => ({
      ...(c || {}),
      command: (c && c.command) || name
    }))
    if (commands.value.length) selected.value = commands.value[0]
  } else {
    error.value = res.error || t('api.loadError')
  }
}

function select(c) {
  selected.value = c
}

onMounted(load)
</script>

<template>
  <section class="svc-api">
    <div class="svc-api__list">
      <CommandList
        :commands="commands"
        :selected-name="selected && selected.command"
        title-key="svc.serviceApi"
        @select="select"
      />
    </div>
    <div class="svc-api__detail">
      <CommandDetail v-if="selected" :item="selected" />
      <div v-else class="svc-api__empty">{{ t('api.select') }}</div>
    </div>
    <p v-if="error" class="view-error">{{ error }}</p>
  </section>
</template>
