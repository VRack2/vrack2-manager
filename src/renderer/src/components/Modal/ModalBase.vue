<script setup>
import { useEscape } from '../../composables/useEscape.js'
import Icon from '../Icon.vue'
import './modal-base.css'

defineProps({
  title: { type: String, default: '' },
  width: { type: String, default: '440px' },
  // Опциональная фиксированная высота панели: стабильна при переключении
  // вкладок/смене контента (скролл тела), вместо сжатия по высоте таба.
  height: { type: String, default: '' },
  // Опциональный класс на панель: точечная отмена обводок хедера и т.п.
  panelClass: { type: String, default: '' },
  closeLabel: { type: String, default: '' },
  // false — контент сам управляет отступами (вкладки, полноэкранные панели).
  bodyPadded: { type: Boolean, default: true }
})
const emit = defineEmits(['close'])

useEscape(() => emit('close'))
</script>

<template>
  <div class="modal-base__overlay" @click.self="emit('close')">
    <div class="modal-base__panel" :class="panelClass || null" :style="height ? { width, height } : { width }" role="dialog" aria-modal="true">
      <!-- С nav-слотом хедер не рендерится: его роль играет строка табов
           во всю ширину, справа — крестик. -->
      <div v-if="$slots.nav" class="modal-base__nav">
        <slot name="nav" />
        <button class="modal-base__close" @click="emit('close')" :title="closeLabel">
          <Icon name="close" :size="16" />
        </button>
      </div>
      <div v-else class="modal-base__head">
        <h3 class="modal-base__title">{{ title }}</h3>
        <button class="modal-base__close" @click="emit('close')" :title="closeLabel">
          <Icon name="close" :size="16" />
        </button>
      </div>
      <div class="modal-base__body" :class="{ 'modal-base__body--plain': !bodyPadded }">
        <slot />
      </div>
      <div v-if="$slots.foot" class="modal-base__foot">
        <slot name="foot" />
      </div>
    </div>
  </div>
</template>
