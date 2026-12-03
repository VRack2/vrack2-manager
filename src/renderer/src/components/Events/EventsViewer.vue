<script setup>
import { computed, ref } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import DeviceEventItem from '../Service/Device/Events/DeviceEventItem.vue'
import './events-viewer.css'

// Общая лента событий с панелью управления: воспроизведение/пауза/очистка,
// развернуть/свернуть/полная информация и количество показываемых. Используется
// и на вкладке устройства, и в «Просмотре событий» консоли. Пауза замораживает
// показанные события; входящий поток в сторе не трогается. service/device
// опциональны: без них путь строки берётся из самих событий (общий пул консоли).
const props = defineProps({
  events: { type: Array, required: true },
  service: { type: String, default: '' },
  device: { type: String, default: '' },
  title: { type: String, default: '' },
  emptyText: { type: String, default: '' },
})
const emit = defineEmits(['clear'])

const { t } = useI18n()

const playing = ref(true)
const expandAll = ref(false)
const collapseAll = ref(false)
const fullInfo = ref(false)
const showMax = ref(15)
const frozen = ref(null)

const visible = computed(() => {
  const source = playing.value ? props.events : frozen.value ?? []
  return source.slice(-showMax.value).reverse()
})

function play() {
  playing.value = true
  frozen.value = null
}
function pause() {
  if (!playing.value) return
  frozen.value = [...props.events]
  playing.value = false
}
function clear() {
  frozen.value = playing.value ? null : []
  emit('clear')
}
function toggleExpand() {
  expandAll.value = !expandAll.value
  if (expandAll.value) collapseAll.value = false
}
function toggleCollapse() {
  collapseAll.value = !collapseAll.value
  if (collapseAll.value) expandAll.value = false
}
</script>

<template>
  <section class="events-viewer">
    <header class="events-viewer__bar">
      <span v-if="title" class="events-viewer__title">{{ title }}</span>

      <div class="events-viewer__controls">
        <div class="events-viewer__group">
          <button type="button" class="events-viewer__btn" :disabled="playing" :title="t('svc.devEventPlay')" @click="play">
            <Icon name="play" :size="15" />
          </button>
          <button type="button" class="events-viewer__btn" :disabled="!playing" :title="t('svc.devEventPause')" @click="pause">
            <Icon name="pause" :size="15" />
          </button>
          <button type="button" class="events-viewer__btn" :title="t('svc.devEventClear')" @click="clear">
            <Icon name="delete" :size="15" />
          </button>
        </div>

        <div class="events-viewer__group">
          <button
            type="button"
            class="events-viewer__btn events-viewer__btn--round"
            :class="{ active: expandAll }"
            :title="t('svc.devEventExpand')"
            @click="toggleExpand"
          >
            <Icon name="plus" :size="15" />
          </button>
          <button
            type="button"
            class="events-viewer__btn events-viewer__btn--round"
            :class="{ active: collapseAll }"
            :title="t('svc.devEventCollapse')"
            @click="toggleCollapse"
          >
            <Icon name="minus" :size="15" />
          </button>
          <button
            type="button"
            class="events-viewer__btn events-viewer__btn--round"
            :class="{ active: fullInfo }"
            :title="t('svc.devEventFullInfo')"
            @click="fullInfo = !fullInfo"
          >
            <Icon name="file-text" :size="15" />
          </button>
        </div>
      </div>

      <label class="events-viewer__count">
        {{ t('svc.devEventsCount') }}
        <select v-model.number="showMax">
          <option :value="15">15</option>
          <option :value="30">30</option>
          <option :value="60">60</option>
        </select>
      </label>
    </header>

    <div class="events-viewer__stripe" :class="{ receiving: playing }" aria-hidden="true"></div>

    <ul class="events-viewer__list">
      <DeviceEventItem
        v-for="e in visible"
        :key="e.id"
        :event="e"
        :service="e.service || service"
        :device="e.device || device"
        :expand-all="expandAll"
        :collapse-all="collapseAll"
        :full-info="fullInfo"
      />
    </ul>
    <p v-if="!visible.length" class="events-viewer__empty">{{ emptyText || t('svc.devEventsEmpty') }}</p>
  </section>
</template>
