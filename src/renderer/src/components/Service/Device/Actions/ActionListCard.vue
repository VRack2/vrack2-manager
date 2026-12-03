<script setup>
import { shallowRef } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import Icon from '../../../Icon.vue'
import './action-list-card.css'

// Левая панель «Экшенов»: список экшенов устройства (name + описание).
// Выбор экшена — v-model: имя выбранного экшена. Кнопка «В консоль»
// (canPin) крепит экшен в консоль сессии; на секунду становится «галочкой».
const props = defineProps({
  actions: { type: Object, required: true },
  modelValue: { type: String, default: '' },
  canPin: { type: Boolean, default: false },
})
defineEmits(['update:model-value', 'pin'])

const { t } = useI18n()
const short = (s) => (typeof s === 'string' ? s.slice(0, 60) : '')

const pinned = shallowRef({})
function pin(name) {
  pinned.value = { ...pinned.value, [name]: true }
  setTimeout(() => {
    const next = { ...pinned.value }
    delete next[name]
    pinned.value = next
  }, 1200)
}
</script>

<template>
  <section class="act-list card">
    <h3 class="act-list__title">{{ t('svc.actSelectTitle') }}</h3>
    <ul class="act-list__items">
      <li v-for="(act, name) in actions" :key="'act-' + name" class="act-list__row">
        <button
          type="button"
          class="act-list__item"
          :class="{ active: name === modelValue }"
          @click="$emit('update:model-value', name)"
        >
          <span class="act-list__name">{{ name }}</span>
          <span v-if="act.description" class="act-list__desc">{{ short(act.description) }}</span>
        </button>
        <button
          v-if="canPin"
          type="button"
          class="act-list__pin"
          :class="{ pinned: pinned[name] }"
          :title="pinned[name] ? t('svc.actPinned') : t('svc.actPin')"
          @click.stop="pin(name); $emit('pin', name)"
        >
          <Icon :name="pinned[name] ? 'check' : 'plus'" :size="13" />
        </button>
      </li>
    </ul>
    <p v-if="!Object.keys(actions).length" class="act-list__empty">{{ t('svc.actNone') }}</p>
  </section>
</template>
