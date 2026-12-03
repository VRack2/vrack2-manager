<script setup>
// Полноэкранная схема сервиса без внешнего обрамления: канвас на весь экран,
// кнопка закрытия — в тулбаре канваса рядом с «auto».
// Структуру передаём как есть (map из structureGet), конвертирует адаптер.
import { computed, ref } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { useEscape } from '../../../composables/useEscape.js'
import Icon from '../../Icon.vue'
import GraphCanvas from '../../Graph/GraphCanvas.vue'
import { toRawStructure } from '../../../graph/structureAdapter.js'
import { StructureLayout } from '../../../graph/structure-layout.js'
import './service-structure-modal.css'

const props = defineProps({
  structure: { type: Object, required: true },
  // Async (positions) -> { ok, error }: сохраняет раскладку на сервере
  // (structureUpdate). Без него кнопка «Сохранить» не показывается.
  saveLayout: { type: Function, default: null },
  // Async () -> { ok, error }: перечитывает структуру с сервера
  // (structureGet) — канвас заново сидируется сохранёнными клетками.
  reloadLayout: { type: Function, default: null }
})
const emit = defineEmits(['close'])

const { t } = useI18n()
const rawStructure = computed(() => toRawStructure(props.structure))
// Сохранённые на сервере клетки (display.row/col) — стартовые позиции канваса.
const savedPositions = computed(() => StructureLayout.positions(props.structure))
const canvas = ref(null)
const saving = ref(false)
const saved = ref(false)
const saveError = ref('')
const reloading = ref(false)
const reloaded = ref(false)
const reloadError = ref('')

async function onSave() {
  if (!props.saveLayout || saving.value) return
  saving.value = true
  saveError.value = ''
  saved.value = false
  const positions = canvas.value?.currentPositions() ?? {}
  const res = await props.saveLayout(positions)
  saving.value = false
  if (res && res.ok) {
    saved.value = true
    setTimeout(() => (saved.value = false), 2000)
  } else {
    saveError.value = (res && res.error) || t('svc.structureSaveError')
  }
}

async function onReload() {
  if (!props.reloadLayout || reloading.value) return
  reloading.value = true
  reloadError.value = ''
  reloaded.value = false
  const res = await props.reloadLayout()
  reloading.value = false
  if (res && res.ok) {
    reloaded.value = true
    setTimeout(() => (reloaded.value = false), 2000)
  } else {
    reloadError.value = (res && res.error) || t('svc.structureReloadError')
  }
}

useEscape(() => emit('close'))
</script>

<template>
  <div class="svc-structure" role="dialog" aria-modal="true" :aria-label="t('svc.serviceStructure')">
    <GraphCanvas ref="canvas" :structure="rawStructure" :unit="44" :positions="savedPositions">
      <template #toolbar>
        <button
          v-if="reloadLayout"
          type="button"
          class="svc-structure__save svc-structure__reload"
          :class="{ 'svc-structure__save--saved': reloaded, 'svc-structure__save--error': reloadError }"
          :disabled="reloading"
          :title="reloadError || (reloaded ? t('svc.structureReloaded') : t('svc.structureReload'))"
          :aria-label="t('svc.structureReload')"
          @mousedown.stop
          @click="onReload"
        >
          <Icon :name="reloaded ? 'check' : 'refresh'" :size="16" />
        </button>
        <button
          v-if="saveLayout"
          type="button"
          class="svc-structure__save"
          :class="{ 'svc-structure__save--saved': saved, 'svc-structure__save--error': saveError }"
          :disabled="saving"
          :title="saveError || (saved ? t('svc.structureSaved') : t('svc.structureSave'))"
          :aria-label="t('svc.structureSave')"
          @mousedown.stop
          @click="onSave"
        >
          <Icon :name="saved ? 'check' : 'save'" :size="16" />
        </button>
        <button
          type="button"
          class="svc-structure__close"
          :title="t('svc.structureClose')"
          :aria-label="t('svc.structureClose')"
          @mousedown.stop
          @click="emit('close')"
        >
          <Icon name="close" :size="16" />
        </button>
      </template>
    </GraphCanvas>
  </div>
</template>
