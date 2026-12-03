<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import ConnectionManager from '../components/ConnectionManager.vue'
import '../styles/connections-view.css'

const router = useRouter()
const connectError = ref('')

// Сначала реальное подключение: без него сессионный интерфейс не показываем —
// иначе на экране остаются пустые или устаревшие данные.
async function onOpen(id) {
  connectError.value = ''
  const res = await window.v2.session.open(id)
  if (res && res.ok) router.push('/session/' + id)
  else connectError.value = (res && res.error) || 'Не удалось подключиться'
}
</script>

<template>
  <div class="connections-view">
    <div v-if="connectError" class="connections-view__error">{{ connectError }}</div>
    <ConnectionManager @open="onOpen" />
  </div>
</template>
