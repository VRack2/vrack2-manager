<script setup>
import { inject, computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import ServiceList from './ServiceList.vue'
import { SESSION_SECTIONS } from './session-sections.js'
import { useServiceIds } from '../../composables/useServiceIds.js'

const session = inject('session')
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { showIds, toggleIds } = useServiceIds()

// ← выключена: ≡ сворачивает панель в узкую полосу и разворачивает назад.
// ← включена: слева всегда полоса с вертикальным именем сервиса, а ≡
// показывает или прячет плавающее меню поверх контента.
// collapsed — «меню скрыто/свёрнуто», floating — способ. Оба переживаются
// перезагрузкой.
const STATE_KEY = 'v2manager.sidebarState'

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY)) || {}
  } catch {
    return {}
  }
}

const saved = loadSaved()
const collapsed = ref(Boolean(saved.collapsed))
const floating = ref(Boolean(saved.floating))

function persist() {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify({ collapsed: collapsed.value, floating: floating.value }))
  } catch {
    // хранилище недоступно — режим живёт до перезагрузки
  }
}

function toggleCollapse() {
  collapsed.value = !collapsed.value
  persist()
}

function toggleFloating() {
  floating.value = !floating.value
  persist()
}

// В плавающем режиме меню — временное: убрали мышь, и оно прячется.
function onMenuLeave() {
  if (floating.value && !collapsed.value) {
    collapsed.value = true
    persist()
  }
}

// Секции — общий конфиг с верхней панелью SessionTopNav.
const sections = SESSION_SECTIONS

const services = inject('services')

// Открытый сервис — вертикальная подпись с лампочкой состояния в
// свёрнутом/плавающем режиме.
const miniService = computed(() => {
  const sid = route.params.sid
  if (!sid) return null
  const s = services.state.map[String(sid)]
  return s && !s.deleted ? s : null
})
const miniName = computed(() => (miniService.value ? miniService.value.name : ''))

const STATUS_KEYS = ['idle', 'connecting', 'connected', 'error', 'closed']
const statusLabel = computed(() => {
  const s = session.state.status
  return STATUS_KEYS.includes(s) ? t('status.' + s) : s
})

function activeName() {
  // На любой странице сервиса (включая вложенные вкладки устройства) —
  // ни одна секция не активна; активен сам сервис в списке ниже.
  if (route.matched.some((r) => r.name === 'session-service')) return null
  if (route.name === 'session-keys') return 'keys'
  if (route.name === 'session-devices') return 'devices'
  if (route.name === 'session-api') return 'api'
  if (route.name === 'session-mcp') return 'mcp'
  return 'server'
}

function go(section) {
  if (section.to === null) return
  const base = '/session/' + route.params.id
  router.push(section.to ? base + '/' + section.to : base)
}
</script>

<template>
  <aside
    class="sess-nav"
    :class="{
      'is-mini': !floating && collapsed,
      'is-float': floating,
      'is-float-hidden': floating && collapsed
    }"
  >
    <!-- Статичная строка режимов: сворачивание и «поверх контента». -->
    <div class="sess-nav__tools">
      <button
        type="button"
        class="sess-nav__tool-btn"
        :class="{ 'is-on': collapsed }"
        :title="t('nav.collapsePanel')"
        @click="toggleCollapse"
      >
        <Icon name="menu" :size="15" />
      </button>
      <button
        type="button"
        class="sess-nav__tool-btn"
        :class="{ 'is-on': floating }"
        :title="t('nav.overlayPanel')"
        @click="toggleFloating"
      >
        <Icon name="arrow-left" :size="15" />
      </button>
      <button
        type="button"
        class="sess-nav__tool-btn"
        :class="{ 'is-on': showIds }"
        :title="t('nav.showIds')"
        @click="toggleIds"
      >
        <Icon name="hash" :size="15" />
      </button>
    </div>
    <div v-if="(floating || collapsed) && miniName" class="sess-nav__mini">
      <span
        class="sess-nav__mini-dot"
        :class="{ run: miniService.run, err: miniService.errors > 0 }"
      ></span>
      <span class="sess-nav__mini-name">{{ miniName }}</span>
    </div>
    <!-- Статус сессии показывается в топбаре (Teleport в слот App.vue). -->
    <Teleport to="#topbar-status-slot" defer>
      <div class="sess-nav__status">
        <span class="sess-nav__dot" :class="'st-' + session.state.status"></span>
        <span>{{ statusLabel }}</span>
        <span v-if="session.state.status === 'connected'" class="sess-nav__level">
          Level {{ session.state.level }}
        </span>
      </div>
    </Teleport>

    <!-- Секции временно скрыты: дублируют верхнюю панель SessionTopNav.
    <nav class="sess-nav__sections">
      <div class="sess-nav__title">{{ t('nav.service') }}</div>
      <button
        v-for="s in sections"
        :key="s.name"
        class="sess-nav__item"
        :class="{ active: activeName() === s.name, disabled: s.to === null }"
        @click="go(s)"
      >
        <span class="sess-nav__icon"><Icon :name="s.icon" :size="18" /></span>
        <span>{{ t(s.labelKey) }}</span>
      </button>
    </nav>
    -->

    <div class="sess-nav__services" @mouseleave="onMenuLeave">
      <ServiceList />
    </div>
  </aside>
</template>