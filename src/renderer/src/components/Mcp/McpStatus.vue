<script setup>
import { computed } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import './mcp-status.css'

const props = defineProps({
  status: { type: Object, required: true },
  settings: { type: Object, required: true },
  busy: { type: Boolean, default: false },
  sessionConnected: { type: Boolean, default: false },
})
const emit = defineEmits(['toggle'])

const { t } = useI18n()

const on = computed(() => !!props.status.running)
const stateClass = computed(() => {
  if (props.status.error) return 'is-error'
  return on.value ? 'is-on' : 'is-off'
})
const stateLabel = computed(() => {
  if (props.status.error) return t('mcp.error')
  return on.value ? t('mcp.running') : t('mcp.stopped')
})
</script>

<template>
  <section class="mcp-status card" :class="stateClass">
    <div class="mcp-status__main">
      <span class="mcp-status__dot"></span>
      <div class="mcp-status__text">
        <div class="mcp-status__title">{{ t('mcp.title') }}</div>
        <div class="mcp-status__state">
          {{ stateLabel }}
          <span v-if="status.error" class="mcp-status__err">— {{ status.error }}</span>
        </div>
      </div>
      <button
        type="button"
        class="mcp-switch"
        :class="{ on }"
        :disabled="busy"
        role="switch"
        :aria-checked="on"
        @click="emit('toggle', !on)"
      >
        <span class="mcp-switch__knob"></span>
      </button>
    </div>

    <div class="mcp-status__rows">
      <div class="mcp-status__row">
        <span class="mcp-status__k">{{ t('mcp.endpoint') }}</span>
        <code class="mcp-status__v">{{ status.endpoint }}</code>
      </div>
      <div class="mcp-status__row">
        <span class="mcp-status__k">{{ t('mcp.auth') }}</span>
        <code class="mcp-status__v">{{ settings.token ? t('mcp.authBearer') : t('mcp.authNone') }}</code>
      </div>
    </div>

    <p v-if="on && !sessionConnected" class="mcp-status__note">
      <Icon name="warning" :size="15" /> {{ t('mcp.noSessionNote') }}
    </p>
  </section>
</template>
