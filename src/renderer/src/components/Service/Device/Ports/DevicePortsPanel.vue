<script setup>
import { computed, inject, shallowRef } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import Icon from '../../../Icon.vue'
import PortsHintCard from './PortsHintCard.vue'
import './device-ports-panel.css'

// Вкладка «Порты» устройства: слева список выходов (direct === 'output') из
// structure[deviceId].ports, справа — подсказка, как это работает.
// Кнопка «В консоль» крепит выход в консоль сессии — там появляется карточка
// захвата (serviceDeviceOutputListen).
// Принцип как у экшенов/метрик: список + пин, только пин — за выход.
const props = defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, required: true },
  structure: { type: Object, default: () => ({}) },
})

const { t } = useI18n()
const consoleWidgets = inject('console', null)

const outputs = computed(() => {
  const dev = (props.structure ?? {})[props.deviceId]
  const ports = dev && Array.isArray(dev.ports) ? dev.ports : []
  return ports.filter((p) => p && p.direct === 'output' && p.port)
})

const short = (s) => (typeof s === 'string' ? s.slice(0, 60) : '')

const pinned = shallowRef({})
function pin(name) {
  if (!consoleWidgets) return
  consoleWidgets.addPort(props.sid, props.deviceId, name)
  pinned.value = { ...pinned.value, [name]: true }
  setTimeout(() => {
    const next = { ...pinned.value }
    delete next[name]
    pinned.value = next
  }, 1200)
}
</script>

<template>
  <div class="dev-ports">
    <div class="dev-ports__left">
      <section class="dev-ports__list card">
        <h3 class="dev-ports__title">{{ t('svc.portOutputsTitle') }}</h3>
        <ul class="dev-ports__items">
          <li v-for="p in outputs" :key="'port-' + p.port" class="dev-ports__row">
            <span class="dev-ports__item">
              <span class="dev-ports__name">{{ p.port }}</span>
              <span class="dev-ports__type">({{ p.type || 'standart' }})</span>
              <span v-if="p.description" class="dev-ports__desc">{{ short(p.description) }}</span>
            </span>
            <button
              v-if="consoleWidgets"
              type="button"
              class="dev-ports__pin"
              :class="{ pinned: pinned[p.port] }"
              :title="pinned[p.port] ? t('svc.actPinned') : t('svc.actPin')"
              @click="pin(p.port)"
            >
              <Icon :name="pinned[p.port] ? 'check' : 'plus'" :size="13" />
            </button>
          </li>
        </ul>
        <p v-if="!outputs.length" class="dev-ports__empty">{{ t('svc.portNone') }}</p>
      </section>
    </div>

    <div class="dev-ports__right">
      <PortsHintCard />
    </div>
  </div>
</template>
