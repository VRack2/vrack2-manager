import { ref } from 'vue'

// Глобальный переключатель показа ID сервисов в списке: кнопка в панели
// (SessionNav) и чтение в ServiceList. Выбор переживает перезагрузку.
const STORAGE_KEY = 'v2manager.showServiceIds'

function load() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== '0'
  } catch {
    return true
  }
}

const showIds = ref(load())

function toggleIds() {
  showIds.value = !showIds.value
  try {
    localStorage.setItem(STORAGE_KEY, showIds.value ? '1' : '0')
  } catch {
    // хранилище недоступно — переключатель живёт до перезагрузки
  }
}

export function useServiceIds() {
  return { showIds, toggleIds }
}
