<script setup>
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import './service-controls.css'

// Кнопки управления сервисом: проверка, запуск, остановка, перезапуск, очистка ошибок.
const props = defineProps({
  run: { type: Boolean, default: false },
  errors: { type: Number, default: 0 },
  busy: { type: Boolean, default: false }
})
defineEmits(['check', 'start', 'stop', 'restart', 'clear'])
const { t } = useI18n()
</script>

<template>
  <div class="svc-controls">
    <button
      type="button"
      class="svc-controls__btn svc-controls__btn--check"
      :disabled="busy"
      :title="t('svc.check')"
      @click="$emit('check')"
    >
      <Icon name="check" :size="15" />
    </button>
    <button
      type="button"
      class="svc-controls__btn svc-controls__btn--start"
      :disabled="busy || run"
      :title="t('svc.start')"
      @click="$emit('start')"
    >
      <Icon name="play" :size="15" />
    </button>
    <button
      type="button"
      class="svc-controls__btn svc-controls__btn--stop"
      :disabled="busy || !run"
      :title="t('svc.stop')"
      @click="$emit('stop')"
    >
      <Icon name="stop" :size="15" />
    </button>
    <button
      type="button"
      class="svc-controls__btn svc-controls__btn--restart"
      :disabled="busy"
      :title="t('svc.restart')"
      @click="$emit('restart')"
    >
      <Icon name="restart" :size="15" />
    </button>
    <button
      type="button"
      class="svc-controls__btn svc-controls__btn--clear"
      :disabled="busy || !errors"
      :title="t('svc.clearErrors')"
      @click="$emit('clear')"
    >
      <Icon name="delete" :size="15" />
      <span class="svc-controls__clear-text">{{ t('svc.errorsWord') }}</span>
      <span v-if="errors" class="svc-controls__badge">{{ errors }}</span>
    </button>
  </div>
</template>
