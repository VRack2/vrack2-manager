<script setup>
import { computed, shallowRef } from 'vue'
import { JsonHighlighter } from '../../../../utils/json-highlight.js'
import './action-json-block.css'

// Раскрываемый блок с заголовком и содержимым: JSON (через подсветку журнала)
// либо произвольный текст/структура через слот.
const props = defineProps({
  title: { type: String, required: true },
  value: { type: null, default: null },
  json: { type: Boolean, default: true },
  defaultOpen: { type: Boolean, default: true },
})

const open = shallowRef(props.defaultOpen)
const highlighter = new JsonHighlighter()
const html = computed(() => (props.json ? highlighter.html(props.value) : ''))
</script>

<template>
  <div class="act-block">
    <button
      v-if="title"
      type="button"
      class="act-block__head"
      :aria-expanded="String(open)"
      @click="open = !open"
    >
      {{ title }}
    </button>
    <div v-show="open" class="act-block__body">
      <slot>
        <pre class="act-block__json" v-html="html"></pre>
      </slot>
    </div>
  </div>
</template>
