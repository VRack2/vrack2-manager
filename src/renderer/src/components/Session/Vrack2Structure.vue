<script setup>
import { inject, ref } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import ServiceStructureModal from '../Service/Structure/ServiceStructureModal.vue'
import { StructureLayout } from '../../graph/structure-layout.js'

// Vrack2Structure — модалка структуры VRack2: та же схема и сохранение
// раскладки, что у сервиса, но структура статического сервиса 'vrack2'.
const VRACK2_ID = 'vrack2'

const session = inject('session')
const { t } = useI18n()

const structure = ref({})
const show = ref(false)

async function loadStructure() {
  return session.command('structureGet', { id: VRACK2_ID })
}

// Открытие по кнопке: сначала загружаем структуру, пустую не показываем.
async function open() {
  const res = await loadStructure()
  if (res.ok && res.data && Object.keys(res.data).length) {
    structure.value = res.data
    show.value = true
  }
}

async function reloadLayout() {
  const res = await loadStructure()
  if (!res.ok || !res.data || !Object.keys(res.data).length) {
    return { ok: false, error: res.error || t('svc.structureReloadError') }
  }
  structure.value = res.data
  return { ok: true }
}

async function saveLayout(positions) {
  const fresh = await loadStructure()
  if (!fresh.ok || !fresh.data) return { ok: false, error: fresh.error || t('svc.structureSaveError') }
  const next = StructureLayout.apply(fresh.data, positions)
  const res = await session.command('structureUpdate', { id: VRACK2_ID, structure: next })
  if (!res.ok) return { ok: false, error: res.error || t('svc.structureSaveError') }
  structure.value = next
  return { ok: true }
}

defineExpose({ open })
</script>

<template>
  <!-- Модалка открывается из топбара (drag-region="deep"), поэтому уезжает в body:
       иначе Tauri считает canvas схемы частью drag-области и pan тащит окно. -->
  <Teleport to="body">
    <ServiceStructureModal
      v-if="show && Object.keys(structure).length"
      :structure="structure"
      :save-layout="saveLayout"
      :reload-layout="reloadLayout"
      @close="show = false"
    />
  </Teleport>
</template>
