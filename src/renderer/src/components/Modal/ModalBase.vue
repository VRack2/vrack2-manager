<script setup>
import { useEscape } from '../../composables/useEscape.js'
import Icon from '../Icon.vue'
import './modal-base.css'

defineProps({
  title: { type: String, default: '' },
  width: { type: String, default: '440px' },
  closeLabel: { type: String, default: '' },
  // false — контент сам управляет отступами (вкладки, полноэкранные панели).
  bodyPadded: { type: Boolean, default: true }
})
const emit = defineEmits(['close'])

useEscape(() => emit('close'))
</script>

<template>
  <div class="modal-base__overlay" @click.self="emit('close')">
    <div class="modal-base__panel" :style="{ width }" role="dialog" aria-modal="true">
      <div class="modal-base__head">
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
