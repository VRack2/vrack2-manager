<script setup>
import { computed, onUnmounted, reactive, shallowRef } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import ServicePath from '../ServicePath.vue'
import { PortCapture } from './port-capture.js'
import { ansiTokens } from './ansi-lines.js'
import '../../styles/unpin-button.css'
import './console-port-card.css'

// Карточка прикреплённого выхода устройства в консоли: хедер с кнопкой
// «Открепить», путём services.<sid>.devices.<dev>.outputs.<port> и кнопкой
// захвата (play/stop), ниже — результат последнего захвата с меткой времени
// или ошибка. Цикл захвата живёт в PortCapture (reactive-экземпляр на пин).
const props = defineProps({
  pin: { type: Object, required: true },
  command: { type: Function, required: true },
})
defineEmits(['remove'])

const { t } = useI18n()

const capture = shallowRef(
  reactive(
    new PortCapture({
      command: props.command,
      service: props.pin.service,
      device: props.pin.device,
      port: props.pin.port,
    })
  )
)

const resultText = computed(() => {
  const res = capture.value.result
  if (res === null || res === undefined) return ''
  return typeof res === 'string' ? res : JSON.stringify(res, null, 2)
})

const resultTokens = computed(() => ansiTokens(resultText.value))

const captureTime = computed(() =>
  capture.value.timestamp ? new Date(capture.value.timestamp).toLocaleTimeString() : ''
)

onUnmounted(() => capture.value.stop())
</script>

<template>
  <section class="console-port">
    <header class="console-port__head">
      <button type="button" class="unpin-btn" :title="t('console.unpin')" @click="$emit('remove')">
        <Icon name="close" :size="14" />
      </button>
      <span class="console-port__path">
        <ServicePath :sid="pin.service" :device-id="pin.device" /><span class="console-port__port"
          >.outputs.{{ pin.port }}</span
        >
      </span>
      <button
        type="button"
        class="console-port__play"
        :class="{ 'is-listening': capture.listening }"
        :title="capture.listening ? t('console.captureStop') : t('console.capture')"
        @click="capture.toggle()"
      >
        <Icon :name="capture.listening ? 'stop' : 'play'" :size="14" />
      </button>
    </header>
    <div v-if="resultTokens.length" class="console-port__result">
      <div class="console-port__time">{{ t('console.captureTime') }}: {{ captureTime }}</div>
      <pre class="console-port__pre"><span
        v-for="(tok, i) in resultTokens"
        :key="i"
        :class="tok.color ? 'console-port__tok console-port__tok--' + tok.color : ''"
        >{{ tok.text }}</span
      ></pre>
    </div>
    <p v-if="capture.error" class="console-port__error">{{ capture.error }}</p>
  </section>
</template>
