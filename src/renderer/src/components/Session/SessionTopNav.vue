<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import Vrack2Structure from './Vrack2Structure.vue'
import { SESSION_SECTIONS } from './session-sections.js'
import './session-top-nav.css'

// Верхняя панель секций сервиса: кнопка-иконки в топбаре (Teleport в слот
// App.vue, между брендом и консолью/настройками), название секции — в title.
// Боковое меню SessionNav остаётся как есть.
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

const activeName = computed(() => {
  // На любой странице сервиса (включая вложенные вкладки устройства) —
  // ни одна секция не активна; активен сам сервис в списке.
  if (route.matched.some((r) => r.name === 'session-service')) return null
  if (route.name === 'session-keys') return 'keys'
  if (route.name === 'session-devices') return 'devices'
  if (route.name === 'session-api') return 'api'
  if (route.name === 'session-mcp') return 'mcp'
  if (route.name === 'session-about') return 'about'
  return 'server'
})

const structureHost = ref(null)

function go(section) {
  // «Структура» — не раздел, а действие: модалка структуры vrack2.
  if (section.name === 'structure') {
    if (structureHost.value) structureHost.value.open()
    return
  }
  if (section.to === null) return
  const base = '/session/' + route.params.id
  router.push(section.to ? base + '/' + section.to : base)
}
</script>

<template>
  <Teleport to="#topbar-sections-slot" defer>
    <nav class="session-top-nav">
      <button
        v-for="s in SESSION_SECTIONS"
        :key="s.name"
        type="button"
        class="session-top-nav__item"
        :class="{
          active: activeName === s.name,
          disabled: s.to === null && s.name !== 'structure'
        }"
        :aria-current="activeName === s.name ? 'page' : undefined"
        :title="t(s.labelKey)"
        @click="go(s)"
      >
        <Icon :name="s.icon" :size="18" />
      </button>
    </nav>
    <Vrack2Structure ref="structureHost" />
  </Teleport>
</template>
