<script setup>
import { computed } from 'vue'
import { MarkdownRenderer } from '../../utils/markdown-renderer.js'
import './markdown-doc.css'

// Markdown-документ: рендерит markdown (MarkdownRenderer) и перехватывает
// внутренние ссылки-якоря (скролл к заголовку вместо смены hash-роута).
const renderer = new MarkdownRenderer()

const props = defineProps({
  text: { type: String, default: '' }
})

const html = computed(() => renderer.html(props.text))

function onClick(e) {
  const link = e.target.closest('a')
  if (!link) return
  const href = link.getAttribute('href') || ''
  if (!href.startsWith('#')) return
  e.preventDefault()
  const target = document.getElementById(decodeURIComponent(href.slice(1)))
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <div class="md" @click="onClick" v-html="html"></div>
</template>
