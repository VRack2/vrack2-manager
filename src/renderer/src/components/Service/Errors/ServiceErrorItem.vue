<script setup>
import { ref } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import { JsonHighlighter } from '../../../utils/json-highlight.js'
import './service-error-item.css'

// Одна ошибка сервиса (как в rack2-manager): vError — структурированная, иначе message.
// Рекурсивна: вложенные ошибки (vAddErrors) рендерятся этим же виджетом.
const props = defineProps({
  error: { type: Object, required: true },
  sub: { type: Boolean, default: false }
})

const { t } = useI18n()
const expanded = ref(props.sub)
const full = ref(false)
const highlighter = new JsonHighlighter()

function addKeys() {
  return Array.isArray(props.error.vAdd) ? props.error.vAdd : []
}

function fullHtml() {
  return highlighter.html(props.error)
}
</script>

<template>
  <div class="svc-error" :class="{ 'svc-error--sub': sub }">
    <div class="svc-error__head">
      <div class="svc-error__text">
        <template v-if="error.vError">
          <span v-if="error.name" class="svc-error__name">{{ error.name }}</span>
          <span class="svc-error__short">{{ error.vShort }}</span>
          <span v-if="error.vCode" class="svc-error__code">({{ error.vCode }})</span>
          <span v-if="error.vAddErrors && error.vAddErrors.length" class="svc-error__sub-count">
            {{ t('svc.subErrors', { n: error.vAddErrors.length }) }}
          </span>
          <span v-if="error.message" class="svc-error__message">{{ error.message }}</span>
        </template>
        <template v-else>{{ t('svc.errorGeneric') }}: {{ error.message }}</template>
      </div>
      <button
        v-if="!sub"
        type="button"
        class="svc-error__toggle"
        @click="expanded = !expanded"
      >
        {{ expanded ? t('svc.collapse') : t('svc.expand') }}
      </button>
    </div>

    <div v-if="expanded" class="svc-error__body">
      <div v-for="key in addKeys()" :key="key" class="svc-error__detail">
        <span class="svc-error__detail-key">{{ key }}:</span>
        <pre class="svc-error__pre">{{ error[key] }}</pre>
      </div>

      <div v-if="error.stack" class="svc-error__detail">
        <span class="svc-error__detail-key">{{ t('svc.stack') }}</span>
        <pre class="svc-error__pre">{{ error.stack }}</pre>
      </div>

      <div
        v-for="(child, i) in error.vAddErrors || []"
        :key="i"
        class="svc-error__child"
      >
        <ServiceErrorItem :error="child" :sub="true" />
      </div>
      <div v-if="!sub && full" class="svc-error__detail">
        <pre class="svc-error__pre" v-html="fullHtml()"></pre>
      </div>
      <button v-if="!sub" type="button" class="svc-error__toggle" @click="full = !full">
        {{ full ? t('svc.collapse') : t('svc.fullOutput') }}
      </button>
    </div>
  </div>
</template>
