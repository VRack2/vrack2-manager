<script setup>
import { computed, onMounted, onBeforeUnmount, shallowRef } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import { DeviceEventsFeed } from '../../../../stores/device-events-feed.js'
import EventsViewer from '../../../Events/EventsViewer.vue'
import DeviceChannelChips from './DeviceChannelChips.vue'
import DeviceDataCard from './DeviceDataCard.vue'
import './device-events-panel.css'

// Вкладка «События & Данные»: чипы каналов, карточка «Данные» (при активном
// render) и лента событий. Подписки живут в main-процессе; стор зеркалирует
// push-события сессии, снимок device-channels восстанавливает состояние.
const props = defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, required: true },
})

const { t } = useI18n()
const feed = shallowRef(null)

onMounted(() => {
  const store = new DeviceEventsFeed(props.sid, props.deviceId)
  store.attach()
  feed.value = store
  store.pull()
})

onBeforeUnmount(() => {
  if (feed.value) feed.value.detach()
})

const state = computed(() => feed.value?.state ?? { events: [], shares: null, targets: [], ready: false, error: null })
const showData = computed(() => state.value.targets.includes('render'))

function toggleChannel(target, on) {
  feed.value?.setChannel(target, on)
}
function clearEvents() {
  feed.value?.clear()
}
</script>

<template>
  <div class="dev-events-panel">
    <p v-if="state.error" class="dev-events-panel__error">{{ state.error }}</p>

    <section class="dev-events-panel__card">
      <h3 class="dev-events-panel__title">{{ t('svc.devChannelsTitle') }}</h3>
      <DeviceChannelChips :targets="state.targets" @toggle="toggleChannel" />
    </section>

    <DeviceDataCard v-if="showData" :data="state.shares" />

    <EventsViewer
      :events="state.events"
      :service="sid"
      :device="deviceId"
      :title="t('svc.devEventsTitle')"
      @clear="clearEvents"
    />
  </div>
</template>
