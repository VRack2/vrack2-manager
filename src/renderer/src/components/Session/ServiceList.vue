<script setup>
import { inject, ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from '../../composables/useI18n.js'
import { useServiceIds } from '../../composables/useServiceIds.js'
import Icon from '../Icon.vue'

// Базовый список сервисов слева: читает ServicesStore (снимок + канал manager.service)
// и группирует по group, оформляя группы как папки со сворачиванием.
const services = inject('services')
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { showIds } = useServiceIds()

const filterText = ref('')

// Фильтр по состоянию запуска: null — все, 'on' — только запущенные,
// 'off' — только остановленные. Повторный клик по активной кнопке сбрасывает.
const runFilter = ref(null)

function toggleRunFilter(mode) {
  runFilter.value = runFilter.value === mode ? null : mode
}

// Свёрнутые группы (папки). Состояние переживает перезагрузку страницы —
// хранится в localStorage по идентификатору подключения.
function storageKey() {
  return 'v2.serviceGroups.' + route.params.id
}

function loadCollapsed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey()) || '[]'))
  } catch {
    return new Set()
  }
}

const collapsed = ref(loadCollapsed())

watch(
  () => route.params.id,
  () => {
    collapsed.value = loadCollapsed()
  }
)

function toggleGroup(key) {
  const set = new Set(collapsed.value)
  if (set.has(key)) set.delete(key)
  else set.add(key)
  persistCollapsed(set)
}

function persistCollapsed(set) {
  collapsed.value = set
  try {
    localStorage.setItem(storageKey(), JSON.stringify([...set]))
  } catch {
    // хранилище недоступно — сворачивание работает до перезагрузки
  }
}

// Ключ группы сервиса — та же нормализация, что и при группировке.
function groupKeyOf(s) {
  const raw = s.group ? String(s.group).trim() : ''
  return raw.toLowerCase() || '\u0000ungrouped'
}

// Группа открытого сейчас сервиса — её сворачивание подсвечивает папку
// активным фоном вместо активного сервиса внутри.
function collapseAll() {
  const set = new Set()
  for (const s of Object.values(services.state.map)) {
    if (s.deleted) continue
    set.add(groupKeyOf(s))
  }
  persistCollapsed(set)
}

function expandAll() {
  persistCollapsed(new Set())
}

// Переход к сервису внутри свёрнутой группы разворачивает её, иначе
// активный пункт оказался бы спрятан.
watch(
  () => route.params.sid,
  (sid) => {
    if (!sid) return
    const s = services.state.map[String(sid)]
    if (!s || s.deleted) return
    const key = groupKeyOf(s)
    if (collapsed.value.has(key)) {
      const set = new Set(collapsed.value)
      set.delete(key)
      persistCollapsed(set)
    }
  }
)

// Группируем по group (пропуская удалённые), сортируем группы и элементы по имени.
// Ключ группы — нормализованный (trim + регистр): серверный config может
// содержать «Сервисы» и «сервисы» как одну и ту же группу. Отображаем
// наиболее употребительное исходное написание.
const groups = computed(() => {
  const q = filterText.value.trim().toLowerCase()
  const map = new Map()
  for (const s of Object.values(services.state.map)) {
    if (s.deleted) continue
    if (runFilter.value === 'on' && !s.run) continue
    if (runFilter.value === 'off' && s.run) continue
    if (q && !s.name.toLowerCase().includes(q) && !s.id.toLowerCase().includes(q)) continue
    const raw = s.group ? String(s.group).trim() : ''
    const key = raw.toLowerCase() || '\u0000ungrouped'
    if (!map.has(key)) map.set(key, { raw, spellings: new Map(), list: [] })
    const g = map.get(key)
    if (raw) g.spellings.set(raw, (g.spellings.get(raw) || 0) + 1)
    g.list.push(s)
  }
  const arr = [...map.values()].map((g) => {
    let label = t('services.ungrouped')
    if (g.spellings.size) {
      label = [...g.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
    }
    return {
      key: g.raw.toLowerCase() || '\u0000ungrouped',
      group: label,
      list: [...g.list].sort((a, b) => a.name.localeCompare(b.name)),
      run: g.list.reduce((n, s) => n + (s.run ? 1 : 0), 0),
      stopped: g.list.reduce((n, s) => n + (s.run ? 0 : 1), 0),
      // Внутри группы открыт сервис — при свёрнутой папке подсветка
      // активности переезжает на заголовок папки.
      active: g.list.some((s) => isActive(s)),
      // При активном поиске группа всегда развёрнута, иначе сворачивание
      // спрятало бы результат.
      expanded: !collapsed.value.has(g.raw.toLowerCase() || '\u0000ungrouped') || !!q
    }
  })
  arr.sort((a, b) => a.group.localeCompare(b.group))
  return arr
})

// Клик по сервису добавляет L2-панель справа (роут /service/:sid).
function open(s) {
  router.push('/session/' + route.params.id + '/service/' + s.id)
}

function isActive(s) {
  const onService = route.matched.some((r) => r.name === 'session-service')
  return onService && String(route.params.sid) === s.id
}
</script>

<template>
  <div class="service-list" :class="{ 'no-ids': !showIds }">
    <div class="service-list__top">
      <div class="service-list__header">
        <input
          v-model="filterText"
          type="text"
          class="service-list__filter"
          :placeholder="t('services.filter')"
        />
      <div class="service-list__power" role="group">
        <button
          type="button"
          class="service-list__power-btn"
          :title="t('services.collapseAll')"
          @click="collapseAll"
        >
          <Icon name="minus" :size="13" />
        </button>
        <button
          type="button"
          class="service-list__power-btn"
          :title="t('services.expandAll')"
          @click="expandAll"
        >
          <Icon name="plus" :size="13" />
        </button>
      </div>
      <div class="service-list__power service-list__power--run" role="group">
        <button
          type="button"
          class="service-list__power-btn"
          :class="{ 'power-on': runFilter === 'on' }"
          :title="t('services.onlyRun')"
          @click="toggleRunFilter('on')"
        >
          <Icon name="power" :size="13" />
        </button>
        <button
          type="button"
          class="service-list__power-btn"
          :class="{ 'power-off': runFilter === 'off' }"
          :title="t('services.onlyStopped')"
          @click="toggleRunFilter('off')"
        >
          <Icon name="power-off" :size="13" />
        </button>
      </div>
      </div>
    </div>
    <p v-if="services.state.error" class="service-list__error">{{ services.state.error }}</p>
    <p v-else-if="!services.state.ready" class="service-list__empty">{{ t('services.loading') }}</p>
    <p v-else-if="!groups.length" class="service-list__empty">{{ t('services.empty') }}</p>
    <template v-else>
      <div v-for="g in groups" :key="g.key" class="service-list__group">
        <button
          type="button"
          class="service-list__folder"
          :class="{ 'is-collapsed': !g.expanded, 'is-active': g.active }"
          :aria-expanded="String(g.expanded)"
          @click="toggleGroup(g.key)"
        >
          <span class="service-list__folder-caret"><Icon name="chevron" :size="12" /></span>
          <Icon class="service-list__folder-icon" name="folder" :size="14" />
          <span class="service-list__group-title">{{ g.group }}</span>
          <span
            v-if="g.run"
            class="service-list__count count-run"
            :title="t('svc.running') + ': ' + g.run"
          ><i></i>{{ g.run }}</span>
          <span
            v-if="g.stopped"
            class="service-list__count count-stopped"
            :title="t('svc.stopped') + ': ' + g.stopped"
          ><i></i>{{ g.stopped }}</span>
        </button>
        <div v-show="g.expanded" class="service-list__folder-body">
          <button
            v-for="s in g.list"
            :key="s.id"
            type="button"
            class="service-list__item"
            :class="{ active: isActive(s) }"
            :title="s.description || s.id"
            @click="open(s)"
          >
            <span class="service-list__dot" :class="{ run: s.run, err: s.errors > 0 }"></span>
            <span class="service-list__text">
              <span class="service-list__name">{{ s.name }}</span>
              <span v-if="showIds" class="service-list__id">{{ s.id }}</span>
            </span>
            <span v-if="s.errors > 0" class="service-list__badge">{{ s.errors }}</span>
          </button>
        </div>
      </div>
    </template>
  </div>
</template>