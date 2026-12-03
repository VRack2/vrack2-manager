<script setup>
import { computed, ref } from 'vue'
import JsonValueNode from './JsonValueNode.vue'
import { useI18n } from '../../../../composables/useI18n.js'
import './json-value-node.css'

// Узел JSON-дерева (карточка «Данные»): объекты/массивы раскрываются
// переключателем «name: N elements», примитивы подсвечиваются по типу.
const props = defineProps({
  name: { type: String, default: null },
  value: { type: null, default: null },
  root: { type: Boolean, default: false },
})

const { t } = useI18n()
const open = ref(props.root)

const isContainer = computed(() => props.value !== null && typeof props.value === 'object')

const entries = computed(() => {
  if (!isContainer.value) return []
  if (Array.isArray(props.value)) return props.value.map((v, i) => [String(i), v])
  return Object.entries(props.value)
})

const label = computed(() => (props.name === null ? 'root' : props.name))

const valueType = computed(() => {
  const v = props.value
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'number') return 'num'
  if (typeof v === 'boolean') return 'bool'
  return 'str'
})

const display = computed(() => {
  const v = props.value
  return typeof v === 'string' ? v : String(v)
})
</script>

<template>
  <div class="jv-node" :class="{ 'jv-node--root': root }">
    <button v-if="isContainer" type="button" class="jv-node__head" @click="open = !open">
      <span class="jv-node__caret" :class="{ open }"></span>
      <span class="jv-node__key">{{ label }}</span>
      <span class="jv-node__meta">: {{ entries.length }} {{ t('svc.devElements') }}</span>
    </button>
    <div v-else class="jv-node__head jv-node__head--leaf">
      <span class="jv-node__key">{{ label }}</span>:
      <span class="jv-node__value" :class="'jv-node__value--' + valueType">{{ display }}</span>
    </div>
    <div v-if="isContainer && open" class="jv-node__children">
      <JsonValueNode v-for="[k, v] in entries" :key="k" :name="k" :value="v" />
    </div>
  </div>
</template>
